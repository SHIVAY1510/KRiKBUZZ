import asyncio
import time
from collections import defaultdict, deque
from contextlib import asynccontextmanager
from pathlib import Path
from typing import Deque, Dict, Literal

from fastapi import Depends, FastAPI, HTTPException, Query, WebSocket, WebSocketDisconnect, status
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse
from pydantic import BaseModel, EmailStr, Field
from sqlalchemy import func
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from ai import answer_match_question, moderate_chat_message
from auth import create_access_token, get_current_user, hash_password, require_admin, verify_password
from config import settings
from database import Base, SessionLocal, engine, get_db
from live_scores import get_live_scores, get_real_match_info, get_real_match_scorecard, get_real_matches
from models import Ball, ChatMessage, Match, MatchPrediction, Prediction, User
from simulator import advance_match_one_ball, ball_to_dict, build_match_state, calculate_run_rate, format_overs
from websocket import manager

_simulator_task: asyncio.Task | None = None
_chat_rate_windows: Dict[int, Deque[float]] = defaultdict(deque)


def _seed_initial_data():
    db = SessionLocal()
    try:
        if settings.enable_demo_simulator:
            demo = db.query(Match).filter(Match.id == "demo").first()
            if not demo:
                demo = Match(
                    id="demo",
                    title="India vs Australia — T20 Live",
                    team1="India",
                    team2="Australia",
                    team1_short="IND",
                    team2_short="AUS",
                    status="live",
                    current_innings=1,
                    runs=0,
                    wickets=0,
                    legal_balls=0,
                    last_seq=0,
                )
                db.add(demo)
            else:
                db_runs = int(
                    db.query(func.coalesce(func.sum(Ball.total_runs), 0))
                    .filter(Ball.match_id == "demo", Ball.innings == demo.current_innings)
                    .scalar()
                    or 0
                )
                db_balls = int(
                    db.query(func.count(Ball.id))
                    .filter(Ball.match_id == "demo", Ball.innings == demo.current_innings)
                    .scalar()
                    or 0
                )
                db_legal = (
                    db.query(func.count(Ball.id))
                    .filter(Ball.match_id == "demo", Ball.innings == demo.current_innings, Ball.is_legal.is_(True))
                    .scalar()
                    or 0
                )
                db_wickets = (
                    db.query(func.count(Ball.id))
                    .filter(Ball.match_id == "demo", Ball.innings == demo.current_innings, Ball.is_wicket.is_(True))
                    .scalar()
                    or 0
                )
                if (
                    db_runs != demo.runs
                    or int(db_legal) != demo.legal_balls
                    or int(db_wickets) != demo.wickets
                    or db_balls > 160
                ):
                    db.query(Ball).filter(Ball.match_id == "demo").delete(synchronize_session=False)
                    demo.current_innings = 1
                    demo.runs = 0
                    demo.wickets = 0
                    demo.legal_balls = 0
                    demo.target = None

        admin_email = settings.admin_email.strip().lower()
        admin_password = settings.admin_password
        if admin_email and admin_password:
            admin = db.query(User).filter(User.email == admin_email).first()
            if not admin:
                admin = User(
                    email=admin_email,
                    name="Match Admin",
                    password_hash=hash_password(admin_password),
                    role="admin",
                )
                db.add(admin)

        db.commit()
    finally:
        db.close()


async def _demo_simulator_loop():
    while True:
        try:
            await asyncio.sleep(settings.simulator_interval_seconds)
            await advance_match_one_ball("demo", manager)
        except asyncio.CancelledError:
            break
        except Exception:
            await asyncio.sleep(1.0)


@asynccontextmanager
async def lifespan(_app: FastAPI):
    global _simulator_task
    Base.metadata.create_all(bind=engine)
    _seed_initial_data()
    if settings.enable_demo_simulator and (_simulator_task is None or _simulator_task.done()):
        _simulator_task = asyncio.create_task(_demo_simulator_loop())
    try:
        yield
    finally:
        if _simulator_task and not _simulator_task.done():
            _simulator_task.cancel()
            try:
                await _simulator_task
            except asyncio.CancelledError:
                pass


app = FastAPI(title="Krikbuzz Live API", version="1.0.0", lifespan=lifespan)


@app.middleware("http")
async def add_security_headers(request, call_next):
    response = await call_next(request)
    response.headers["X-Content-Type-Options"] = "nosniff"
    response.headers["X-Frame-Options"] = "DENY"
    response.headers["Referrer-Policy"] = "strict-origin-when-cross-origin"
    response.headers["Permissions-Policy"] = "camera=(), microphone=(), geolocation=()"
    return response


allowed_origins = list({
    settings.frontend_url,
    "https://shivay1510.github.io",
    "http://localhost:5173",
    "http://127.0.0.1:5173",
})
app.add_middleware(
    CORSMiddleware,
    allow_origins=allowed_origins,
    allow_credentials=True,
    allow_methods=["GET", "POST", "PUT", "DELETE", "OPTIONS"],
    allow_headers=["Authorization", "Content-Type"],
)


# --- Pydantic Schemas ---


class SignupRequest(BaseModel):
    email: EmailStr
    password: str = Field(min_length=6, max_length=128)
    name: str = Field(min_length=1, max_length=100)


class LoginRequest(BaseModel):
    email: EmailStr
    password: str = Field(min_length=1, max_length=128)


class PredictionRequest(BaseModel):
    innings: int = Field(ge=1, le=2)
    over: int = Field(ge=1, le=20)
    bucket: Literal["0-5", "6-10", "11+"]


class WinnerPredictionRequest(BaseModel):
    predicted_winner: str = Field(min_length=1, max_length=120)


class ChatRequest(BaseModel):
    text: str = Field(min_length=1, max_length=500)


class AskRequest(BaseModel):
    question: str = Field(min_length=1, max_length=400)


def _user_dict(user: User) -> dict:
    return {"id": user.id, "email": user.email, "name": user.name, "role": user.role}


def _match_dict(match: Match) -> dict:
    batting_team = match.team1 if match.current_innings == 1 else match.team2
    bowling_team = match.team2 if match.current_innings == 1 else match.team1
    return {
        "id": match.id,
        "title": match.title,
        "team1": match.team1,
        "team2": match.team2,
        "team1_short": match.team1_short,
        "team2_short": match.team2_short,
        "status": match.status,
        "current_innings": match.current_innings,
        "batting_team": batting_team,
        "bowling_team": bowling_team,
        "runs": match.runs,
        "wickets": match.wickets,
        "legal_balls": match.legal_balls,
        "overs": format_overs(match.legal_balls),
        "current_over": (match.legal_balls // 6) + 1,
        "run_rate": calculate_run_rate(match.runs, match.legal_balls),
        "target": match.target,
        "last_seq": match.last_seq,
    }


def _compute_match_facts(db: Session, match: Match) -> dict:
    state = build_match_state(db, match)
    return {
        "match_id": state["id"],
        "title": state["title"],
        "current_innings": state["current_innings"],
        "batting_team": state["batting_team"],
        "bowling_team": state["bowling_team"],
        "runs": state["runs"],
        "wickets": state["wickets"],
        "overs": state["overs"],
        "run_rate": state["run_rate"],
        "required_run_rate": state["required_run_rate"],
        "target": state["target"],
        "extras": state["extras"],
        "total_balls": state["total_deliveries"],
        "striker": state["striker"],
        "non_striker": state["non_striker"],
        "top_scorer": state["top_scorer"],
        "top_bowler": state["top_bowler"],
        "batting_stats": state["batting_stats"],
        "bowling_stats": state["bowling_stats"],
        "recent_balls": [
            {
                "seq": b["seq"],
                "over": b["over"],
                "ball_in_over": b["ball_in_over"],
                "ball_label": b["ball_label"],
                "batsman": b["batsman"],
                "bowler": b["bowler"],
                "total_runs": b["total_runs"],
                "is_wicket": b["is_wicket"],
            }
            for b in state["last_six"]
        ],
    }


# --- Routes ---


@app.get("/api/health")
def health():
    return {"status": "ok"}


@app.get("/api/live-scores")
async def live_scores(refresh: bool = Query(default=False)):
    return await get_live_scores(force_refresh=refresh)


@app.get("/api/real-matches/live")
async def real_matches_live():
    data = await get_real_matches(force_refresh=False)
    return {
        "source": data["source"],
        "updated_at": data["updated_at"],
        "updated_at_ist": data["updated_at_ist"],
        "matches": data["live"],
        "error": data["error"],
        "message": data["message"],
    }


@app.get("/api/real-matches/upcoming")
async def real_matches_upcoming():
    data = await get_real_matches(force_refresh=False)
    return {
        "source": data["source"],
        "updated_at": data["updated_at"],
        "updated_at_ist": data["updated_at_ist"],
        "matches": data["upcoming"],
        "error": data["error"],
        "message": data["message"],
    }


@app.get("/api/real-matches/recent")
async def real_matches_recent():
    data = await get_real_matches(force_refresh=False)
    return {
        "source": data["source"],
        "updated_at": data["updated_at"],
        "updated_at_ist": data["updated_at_ist"],
        "matches": data["recent"],
        "error": data["error"],
        "message": data["message"],
    }


@app.get("/api/real-matches/refresh")
async def real_matches_refresh():
    return await get_real_matches(force_refresh=True)


@app.post("/api/auth/signup", status_code=status.HTTP_201_CREATED)
def signup(payload: SignupRequest, db: Session = Depends(get_db)):
    email = payload.email.lower().strip()
    existing = db.query(User).filter(User.email == email).first()
    if existing:
        raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail="Email already registered")

    user = User(
        email=email,
        name=payload.name.strip(),
        password_hash=hash_password(payload.password),
        role="fan",
    )
    db.add(user)
    db.commit()
    db.refresh(user)
    token = create_access_token(user.id, user.role)
    return {"token": token, "user": _user_dict(user)}


@app.post("/api/auth/login")
def login(payload: LoginRequest, db: Session = Depends(get_db)):
    email = payload.email.lower().strip()
    user = db.query(User).filter(User.email == email).first()
    if not user or not verify_password(payload.password, user.password_hash):
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Invalid email or password")
    token = create_access_token(user.id, user.role)
    return {"token": token, "user": _user_dict(user)}


@app.get("/api/auth/me")
def me(current_user: User = Depends(get_current_user)):
    return {"user": _user_dict(current_user)}


@app.get("/api/matches")
def list_matches(db: Session = Depends(get_db)):
    matches = db.query(Match).all()
    return {"matches": [_match_dict(m) for m in matches]}


@app.get("/api/matches/live")
async def matches_live():
    return await real_matches_live()


@app.get("/api/matches/upcoming")
async def matches_upcoming():
    return await real_matches_upcoming()


@app.get("/api/matches/recent")
async def matches_recent():
    return await real_matches_recent()


@app.get("/api/matches/refresh")
async def matches_refresh():
    return await real_matches_refresh()


@app.get("/api/matches/{match_id}")
async def get_match(match_id: str, db: Session = Depends(get_db)):
    match = db.query(Match).filter(Match.id == match_id).first()
    if match and (settings.enable_demo_simulator or match_id != "demo"):
        return {"match": build_match_state(db, match)}
    real = await get_real_match_info(match_id)
    if real:
        return {"match": real}
    raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Match not found")


@app.get("/api/matches/{match_id}/scorecard")
async def get_match_scorecard(match_id: str, db: Session = Depends(get_db)):
    match = db.query(Match).filter(Match.id == match_id).first()
    if match and (settings.enable_demo_simulator or match_id != "demo"):
        state = build_match_state(db, match)
        innings_sc = state.get("innings_scorecards") or [
            {
                "inning": f"{state['batting_team']} Inning {state['current_innings']}",
                "batting": state["batting_stats"],
                "bowling": state["bowling_stats"],
                "extras": state.get("extras_breakdown") or {"total": state["extras"]},
                "totals": {
                    "runs": state["runs"],
                    "wickets": state["wickets"],
                    "overs": state["overs"],
                    "run_rate": state["run_rate"],
                },
                "fall_of_wickets": [],
                "partnerships": [],
            }
        ]
        has_data = any((i.get("batting") or i.get("bowling")) for i in innings_sc)
        return {
            "id": state["id"],
            "name": state["title"],
            "status": state["status"],
            "scorecard": innings_sc,
            "scorecard_status": "available" if has_data else "not_started",
            "message": "" if has_data else "No deliveries bowled yet in this match.",
            "source": "internal",
            "is_cached": False,
        }
    sc = await get_real_match_scorecard(match_id)
    if sc:
        return sc
    raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Scorecard not available for this match")


@app.get("/api/matches/{match_id}/balls")
async def get_balls(match_id: str, since: int = Query(default=0, ge=0), db: Session = Depends(get_db)):
    match = db.query(Match).filter(Match.id == match_id).first()
    if match and (settings.enable_demo_simulator or match_id != "demo"):
        balls = (
            db.query(Ball)
            .filter(Ball.match_id == match_id, Ball.seq > since)
            .order_by(Ball.seq.asc())
            .all()
        )
        return {"balls": [ball_to_dict(b) for b in balls]}
    real = await get_real_match_info(match_id)
    if real:
        return {
            "balls": [],
            "source": "cricapi",
            "message": "Ball-by-ball commentary is not provided by CricketData.org for this match.",
        }
    raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Match not found")


@app.post("/api/matches/{match_id}/predictions", status_code=status.HTTP_201_CREATED)
def submit_prediction(
    match_id: str,
    payload: PredictionRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    match = db.query(Match).filter(Match.id == match_id).first()
    if not match:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Match not found")

    # Determine whether the target over has already started
    started_over_in_current_innings = (
        (match.legal_balls // 6) + 1
        if db.query(Ball.id)
        .filter(
            Ball.match_id == match_id,
            Ball.innings == match.current_innings,
            Ball.over == (match.legal_balls // 6) + 1,
        )
        .first()
        else (match.legal_balls // 6)
    )

    if payload.innings < match.current_innings or (
        payload.innings == match.current_innings and payload.over <= started_over_in_current_innings
    ):
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Predictions are locked for this over")

    pred = Prediction(
        match_id=match_id,
        user_id=current_user.id,
        innings=payload.innings,
        over=payload.over,
        bucket=payload.bucket,
    )
    db.add(pred)
    try:
        db.commit()
    except IntegrityError as exc:
        db.rollback()
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="You have already predicted for this innings and over",
        ) from exc

    db.refresh(pred)
    return {
        "prediction": {
            "id": pred.id,
            "match_id": pred.match_id,
            "innings": pred.innings,
            "over": pred.over,
            "bucket": pred.bucket,
            "is_scored": pred.is_scored,
            "points_awarded": pred.points_awarded,
        }
    }


@app.get("/api/matches/{match_id}/predictions")
def get_user_predictions(
    match_id: str,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    preds = (
        db.query(Prediction)
        .filter(Prediction.match_id == match_id, Prediction.user_id == current_user.id)
        .order_by(Prediction.innings.desc(), Prediction.over.desc())
        .all()
    )
    return {
        "predictions": [
            {
                "id": p.id,
                "innings": p.innings,
                "over": p.over,
                "bucket": p.bucket,
                "actual_runs": p.actual_runs,
                "points_awarded": p.points_awarded,
                "is_scored": p.is_scored,
            }
            for p in preds
        ]
    }


@app.post("/api/matches/{match_id}/predict-winner", status_code=status.HTTP_201_CREATED)
async def predict_match_winner(
    match_id: str,
    payload: WinnerPredictionRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    real = await get_real_match_info(match_id)
    if not real:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Match not found")
    if real.get("category") == "recent":
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Predictions are closed because this match has already ended.",
        )

    teams = [t.strip() for t in (real.get("teams") or []) if t and t.strip()]
    choice = payload.predicted_winner.strip()
    if teams and choice not in teams:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"Invalid team choice. Must be one of: {', '.join(teams)}",
        )

    pred = MatchPrediction(
        match_id=match_id,
        match_name=real.get("name") or match_id,
        user_id=current_user.id,
        predicted_winner=choice,
    )
    db.add(pred)
    try:
        db.commit()
    except IntegrityError as exc:
        db.rollback()
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="You have already predicted the winner for this match.",
        ) from exc

    db.refresh(pred)
    return {
        "prediction": {
            "id": pred.id,
            "match_id": pred.match_id,
            "match_name": pred.match_name,
            "predicted_winner": pred.predicted_winner,
            "is_scored": pred.is_scored,
            "points_awarded": pred.points_awarded,
            "created_at": pred.created_at.isoformat(),
        }
    }


@app.get("/api/predictions/me")
def get_all_my_predictions(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    winner_preds = (
        db.query(MatchPrediction)
        .filter(MatchPrediction.user_id == current_user.id)
        .order_by(MatchPrediction.created_at.desc())
        .all()
    )
    over_preds = (
        db.query(Prediction)
        .filter(Prediction.user_id == current_user.id)
        .order_by(Prediction.created_at.desc())
        .all()
    )
    return {
        "match_winner": [
            {
                "id": p.id,
                "match_id": p.match_id,
                "match_name": p.match_name,
                "predicted_winner": p.predicted_winner,
                "actual_winner": p.actual_winner,
                "points_awarded": p.points_awarded,
                "is_scored": p.is_scored,
                "created_at": p.created_at.isoformat(),
            }
            for p in winner_preds
        ],
        "over_runs": [
            {
                "id": p.id,
                "match_id": p.match_id,
                "innings": p.innings,
                "over": p.over,
                "bucket": p.bucket,
                "actual_runs": p.actual_runs,
                "points_awarded": p.points_awarded,
                "is_scored": p.is_scored,
            }
            for p in over_preds
        ],
    }


@app.get("/api/leaderboard")
def get_global_leaderboard(db: Session = Depends(get_db)):
    scores: Dict[int, dict] = {}

    def _ensure_user(uid: int, name: str) -> dict:
        return scores.setdefault(
            uid,
            {
                "user_id": uid,
                "name": name,
                "total_points": 0,
                "exact_predictions": 0,
                "correct_predictions": 0,
                "settled_predictions": 0,
                "pending_predictions": 0,
                "total_predictions": 0,
            },
        )

    # Aggregate over predictions (exclude demo match in production mode)
    over_q = db.query(Prediction, User.name).join(User, Prediction.user_id == User.id)
    if not settings.enable_demo_simulator:
        over_q = over_q.filter(Prediction.match_id != "demo")
    for p, name in over_q.all():
        row = _ensure_user(p.user_id, name)
        row["total_predictions"] += 1
        if p.is_scored:
            row["settled_predictions"] += 1
            pts = int(p.points_awarded or 0)
            row["total_points"] += pts
            if pts == 10:
                row["exact_predictions"] += 1
                row["correct_predictions"] += 1
        else:
            row["pending_predictions"] += 1

    # Aggregate real match winner predictions (include pending users with 0 points until settled)
    win_q = db.query(MatchPrediction, User.name).join(User, MatchPrediction.user_id == User.id)
    for p, name in win_q.all():
        row = _ensure_user(p.user_id, name)
        row["total_predictions"] += 1
        if p.is_scored:
            row["settled_predictions"] += 1
            pts = int(p.points_awarded or 0)
            row["total_points"] += pts
            if pts > 0:
                row["exact_predictions"] += 1
                row["correct_predictions"] += 1
        else:
            row["pending_predictions"] += 1

    # Calculate accuracy strictly on settled predictions (exclude pending!)
    for row in scores.values():
        row["accuracy"] = (
            round((row["correct_predictions"] / row["settled_predictions"]) * 100, 1)
            if row["settled_predictions"] > 0
            else 0.0
        )

    ranked = sorted(
        scores.values(),
        key=lambda x: (
            -x["total_points"],
            -x["exact_predictions"],
            -x["accuracy"],
            -x["total_predictions"],
            x["user_id"],
        ),
    )
    for idx, row in enumerate(ranked):
        row["rank"] = idx + 1
    return {"leaderboard": ranked[:50]}


@app.get("/api/matches/{match_id}/leaderboard")
def get_leaderboard(match_id: str, db: Session = Depends(get_db)):
    match = db.query(Match).filter(Match.id == match_id).first()
    if not match:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Match not found")

    rows = (
        db.query(
            User.id,
            User.name,
            func.coalesce(func.sum(Prediction.points_awarded), 0).label("total_points"),
            func.count(Prediction.id).label("total_predictions"),
        )
        .join(Prediction, Prediction.user_id == User.id)
        .filter(Prediction.match_id == match_id, Prediction.is_scored.is_(True))
        .group_by(User.id, User.name)
        .order_by(func.coalesce(func.sum(Prediction.points_awarded), 0).desc(), User.id.asc())
        .limit(50)
        .all()
    )

    correct_counts = dict(
        db.query(Prediction.user_id, func.count(Prediction.id))
        .filter(Prediction.match_id == match_id, Prediction.is_scored.is_(True), Prediction.points_awarded == 10)
        .group_by(Prediction.user_id)
        .all()
    )

    leaderboard = [
        {
            "rank": idx + 1,
            "user_id": r.id,
            "name": r.name,
            "total_points": int(r.total_points or 0),
            "correct_predictions": int(correct_counts.get(r.id, 0)),
            "total_predictions": int(r.total_predictions),
        }
        for idx, r in enumerate(rows)
    ]
    return {"leaderboard": leaderboard}


@app.get("/api/matches/{match_id}/chat")
def get_chat(match_id: str, db: Session = Depends(get_db)):
    msgs = (
        db.query(ChatMessage)
        .filter(ChatMessage.match_id == match_id)
        .order_by(ChatMessage.id.desc())
        .limit(50)
        .all()
    )
    msgs.reverse()
    return {
        "messages": [
            {
                "id": m.id,
                "user_id": m.user_id,
                "user_name": m.user_name,
                "text": m.text,
                "created_at": m.created_at.isoformat(),
            }
            for m in msgs
        ]
    }


@app.post("/api/matches/{match_id}/chat", status_code=status.HTTP_201_CREATED)
async def post_chat(
    match_id: str,
    payload: ChatRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    match = db.query(Match).filter(Match.id == match_id).first()
    if not match:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Match not found")

    now = time.monotonic()
    window = _chat_rate_windows[current_user.id]
    while window and now - window[0] > 10.0:
        window.popleft()
    if len(window) >= 5:
        raise HTTPException(
            status_code=status.HTTP_429_TOO_MANY_REQUESTS,
            detail="Rate limit exceeded: max 5 messages per 10 seconds",
        )

    allowed, reason = await asyncio.to_thread(moderate_chat_message, payload.text)
    if not allowed:
        raise HTTPException(status_code=status.HTTP_422_UNPROCESSABLE_ENTITY, detail=reason)
    window.append(now)

    msg = ChatMessage(
        match_id=match_id,
        user_id=current_user.id,
        user_name=current_user.name,
        text=payload.text.strip(),
    )
    db.add(msg)
    db.commit()
    db.refresh(msg)

    chat_event = {
        "type": "chat",
        "matchId": match_id,
        "id": msg.id,
        "user_id": msg.user_id,
        "user_name": msg.user_name,
        "text": msg.text,
        "created_at": msg.created_at.isoformat(),
    }
    await manager.broadcast(match_id, chat_event)
    return {"message": chat_event}


@app.post("/api/matches/{match_id}/ask")
async def ask_match(match_id: str, payload: AskRequest, db: Session = Depends(get_db)):
    match = db.query(Match).filter(Match.id == match_id).first()
    if match and (settings.enable_demo_simulator or match_id != "demo"):
        facts = _compute_match_facts(db, match)
        answer = await asyncio.to_thread(answer_match_question, payload.question.strip(), facts)
        return {"answer": answer}

    # Grounded Q&A for real CricketData.org matches
    real = await get_real_match_info(match_id)
    if not real:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Match not found")
    sc = await get_real_match_scorecard(match_id)
    all_batters = []
    all_bowlers = []
    for inn in (sc or {}).get("scorecard") or []:
        all_batters.extend(inn.get("batting") or [])
        all_bowlers.extend(inn.get("bowling") or [])
    all_batters.sort(key=lambda x: (-x["runs"], x["balls"]))
    all_bowlers.sort(key=lambda x: (-x["wickets"], x["runs"]))

    top_b = all_batters[0] if all_batters else None
    top_bw = all_bowlers[0] if all_bowlers else None
    q = payload.question.strip().lower()

    if settings.groq_api_key and not settings.groq_api_key.startswith("your_"):
        facts = {
            "match_id": match_id,
            "title": real.get("name"),
            "batting_team": (real.get("teams") or [""])[0],
            "bowling_team": (real.get("teams") or ["", ""])[1] if len(real.get("teams") or []) > 1 else "",
            "status": real.get("status"),
            "venue": real.get("venue"),
            "scores": real.get("score_lines"),
            "toss": f"{(sc or {}).get('toss_winner', '')} {(sc or {}).get('toss_choice', '')}".strip(),
            "top_scorer": top_b,
            "top_bowler": top_bw,
            "total_balls": sum(b["balls"] for b in all_batters),
        }
        answer = await asyncio.to_thread(answer_match_question, payload.question.strip(), facts)
        return {"answer": answer}

    if ("top scorer" in q or "highest" in q or "most runs" in q) and top_b:
        return {
            "answer": f"Top scorer: {top_b['name']} with {top_b['runs']} runs off {top_b['balls']} balls ({top_b['fours']} fours, {top_b['sixes']} sixes)."
        }
    if ("wicket" in q or "best bowler" in q or "top bowler" in q) and top_bw:
        return {
            "answer": f"Leading bowler: {top_bw['name']} with {top_bw['wickets']} wicket(s) for {top_bw['runs']} runs in {top_bw['overs']} overs (Econ {top_bw['econ']})."
        }
    if "toss" in q and (sc or {}).get("toss_winner"):
        return {"answer": f"Toss: {sc['toss_winner']} elected to {sc.get('toss_choice') or 'play'}."}
    if "venue" in q or "where" in q or "stadium" in q or "ground" in q:
        if real.get("venue"):
            return {"answer": f"Venue: {real['venue']}."}
    if "score" in q or "result" in q or "status" in q or "who won" in q or "summary" in q:
        scores_txt = " | ".join(real.get("score_lines") or [])
        return {"answer": f"{real['name']}: {scores_txt}. Status: {real.get('status')}"}
    return {"answer": "I don't have enough verified match data to answer that question."}


@app.post("/api/matches/{match_id}/simulate")
async def simulate_ball(
    match_id: str,
    _admin: User = Depends(require_admin),
    db: Session = Depends(get_db),
):
    match = db.query(Match).filter(Match.id == match_id).first()
    if not match:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Match not found")
    ball = await advance_match_one_ball(match_id, manager)
    return {"ball": ball}


@app.websocket("/ws")
async def websocket_endpoint(
    websocket: WebSocket,
    matchId: str = Query(default="demo"),
    since: int = Query(default=0, ge=0),
):
    await websocket.accept()
    # Subscribe BEFORE reading DB to eliminate replay/live race conditions
    sub = manager.subscribe(matchId)
    last_sent_seq = since

    try:
        db = SessionLocal()
        try:
            missed_balls = (
                db.query(Ball)
                .filter(Ball.match_id == matchId, Ball.seq > since)
                .order_by(Ball.seq.asc())
                .all()
            )
            missed_payloads = [ball_to_dict(b) for b in missed_balls]
        finally:
            db.close()

        for payload in missed_payloads:
            await websocket.send_json(payload)
            if payload["seq"] > last_sent_seq:
                last_sent_seq = payload["seq"]

        # Drain any live events buffered during DB replay, deduplicating by seq
        while not sub.queue.empty():
            buffered = sub.queue.get_nowait()
            if buffered.get("type") == "ball":
                seq = buffered.get("seq", 0)
                if seq <= last_sent_seq:
                    continue
                last_sent_seq = seq
            await websocket.send_json(buffered)

        # Stream live events and listen for disconnect
        async def _reader():
            while True:
                await websocket.receive_text()

        reader_task = asyncio.create_task(_reader())
        try:
            while True:
                queue_task = asyncio.create_task(sub.queue.get())
                done, _ = await asyncio.wait(
                    {reader_task, queue_task},
                    return_when=asyncio.FIRST_COMPLETED,
                )
                if reader_task in done:
                    queue_task.cancel()
                    break
                msg = queue_task.result()
                if msg.get("type") == "ball":
                    seq = msg.get("seq", 0)
                    if seq <= last_sent_seq:
                        continue
                    last_sent_seq = seq
                await websocket.send_json(msg)
        finally:
            if not reader_task.done():
                reader_task.cancel()
    except WebSocketDisconnect:
        pass
    finally:
        manager.unsubscribe(sub)


# --- Built frontend (present in the container image; absent in local dev) ---

FRONTEND_DIST = (Path(__file__).resolve().parent.parent / "frontend" / "dist").resolve()

if FRONTEND_DIST.is_dir():

    @app.get("/{path:path}", include_in_schema=False)
    def frontend(path: str):
        if path == "api" or path.startswith("api/"):
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Not Found")
        file = (FRONTEND_DIST / path).resolve()
        if file.is_file() and file.is_relative_to(FRONTEND_DIST):
            return FileResponse(file)
        return FileResponse(FRONTEND_DIST / "index.html")
