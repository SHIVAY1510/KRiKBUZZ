import asyncio
import random
from collections import defaultdict
from typing import Dict

from sqlalchemy import func

from ai import generate_ball_commentary
from database import SessionLocal
from models import Ball, Match, Prediction
from websocket import ConnectionManager

BATSMEN_T1 = ["R. Sharma", "V. Kohli", "S. Gill", "S. Yadav", "H. Pandya", "R. Jadeja", "R. Pant"]
BOWLERS_T2 = ["M. Starc", "P. Cummins", "J. Hazlewood", "A. Zampa", "G. Maxwell"]
BATSMEN_T2 = ["T. Head", "M. Marsh", "S. Smith", "G. Maxwell", "M. Stoinis", "J. Inglis", "P. Cummins"]
BOWLERS_T1 = ["J. Bumrah", "M. Siraj", "A. Singh", "K. Yadav", "R. Jadeja"]

_match_locks: Dict[str, asyncio.Lock] = defaultdict(asyncio.Lock)


def format_overs(legal_balls: int) -> str:
    return f"{legal_balls // 6}.{legal_balls % 6}"


def calculate_run_rate(runs: int, legal_balls: int) -> float:
    if legal_balls <= 0:
        return 0.0
    return round((runs / legal_balls) * 6, 2)


def get_bucket(runs: int) -> str:
    if runs <= 5:
        return "0-5"
    if runs <= 10:
        return "6-10"
    return "11+"


def score_prediction(predicted_bucket: str, actual_runs: int) -> int:
    order = ["0-5", "6-10", "11+"]
    actual_bucket = get_bucket(actual_runs)
    diff = abs(order.index(predicted_bucket) - order.index(actual_bucket))
    if diff == 0:
        return 10
    if diff == 1:
        return 3
    return 0


def ball_label(over: int, ball_in_over: int, is_legal: bool) -> str:
    return f"{over - 1}.{ball_in_over}" if is_legal else f"{over - 1}.{ball_in_over}*"


def ball_to_dict(ball: Ball) -> dict:
    return {
        "type": "ball",
        "id": ball.id,
        "matchId": ball.match_id,
        "seq": ball.seq,
        "innings": ball.innings,
        "over": ball.over,
        "ball_in_over": ball.ball_in_over,
        "ball_label": ball_label(ball.over, ball.ball_in_over, ball.is_legal),
        "batsman": ball.batsman,
        "bowler": ball.bowler,
        "runs_off_bat": ball.runs_off_bat,
        "extras": ball.extras,
        "extra_type": ball.extra_type,
        "total_runs": ball.total_runs,
        "is_legal": ball.is_legal,
        "is_wicket": ball.is_wicket,
        "wicket_type": ball.wicket_type,
        "commentary": ball.commentary,
        "score": {
            "runs": ball.score_runs,
            "wickets": ball.score_wickets,
            "overs": ball.score_overs,
            "run_rate": ball.run_rate,
            "innings": ball.innings,
        },
        "created_at": ball.created_at.isoformat() if ball.created_at else None,
    }


def _compute_innings_scorecard(balls: list, innings: int, batting_team: str) -> dict:
    batting_stats: Dict[str, dict] = {}
    bowling_stats: Dict[str, dict] = {}
    over_runs_by_bowler: Dict[tuple, list] = defaultdict(list)
    extras_breakdown = {"b": 0, "lb": 0, "w": 0, "nb": 0, "p": 0, "total": 0}
    total_runs = 0
    total_wickets = 0
    total_legal = 0

    for b in balls:
        total_runs += b.total_runs
        if b.is_wicket:
            total_wickets += 1
        if b.is_legal:
            total_legal += 1

        extras_breakdown["total"] += b.extras
        if b.extra_type == "bye":
            extras_breakdown["b"] += b.extras
        elif b.extra_type == "leg-bye":
            extras_breakdown["lb"] += b.extras
        elif b.extra_type == "wide":
            extras_breakdown["w"] += b.extras
        elif b.extra_type == "no-ball":
            extras_breakdown["nb"] += b.extras

        bat = batting_stats.setdefault(
            b.batsman,
            {
                "name": b.batsman,
                "runs": 0,
                "balls": 0,
                "fours": 0,
                "sixes": 0,
                "dismissal": "not out",
                "is_not_out": True,
                "bowler": "",
            },
        )
        bat["runs"] += b.runs_off_bat
        if b.extra_type != "wide":
            bat["balls"] += 1
        if b.runs_off_bat == 4:
            bat["fours"] += 1
        elif b.runs_off_bat == 6:
            bat["sixes"] += 1
        if b.is_wicket:
            bat["dismissal"] = f"{b.wicket_type or 'out'} b {b.bowler}"
            bat["is_not_out"] = False
            bat["bowler"] = b.bowler

        bowl = bowling_stats.setdefault(
            b.bowler,
            {
                "name": b.bowler,
                "runs_conceded": 0,
                "legal_balls": 0,
                "wickets": 0,
                "wides": 0,
                "no_balls": 0,
                "maidens": 0,
            },
        )
        # Byes and leg-byes are NOT charged to the bowler
        if b.extra_type not in ("bye", "leg-bye"):
            bowl["runs_conceded"] += b.total_runs
        if b.extra_type == "wide":
            bowl["wides"] += 1
        elif b.extra_type == "no-ball":
            bowl["no_balls"] += 1
        if b.is_legal:
            bowl["legal_balls"] += 1
        if b.is_wicket and b.wicket_type != "run out":
            bowl["wickets"] += 1
        over_runs_by_bowler[(b.bowler, b.over)].append(b)

    for (bw_name, _over), o_balls in over_runs_by_bowler.items():
        legal_in_over = sum(1 for ob in o_balls if ob.is_legal)
        charged = sum(ob.total_runs for ob in o_balls if ob.extra_type not in ("bye", "leg-bye"))
        if legal_in_over == 6 and charged == 0:
            bowling_stats[bw_name]["maidens"] += 1

    bat_list = []
    for bt in batting_stats.values():
        sr = round((bt["runs"] / bt["balls"]) * 100, 1) if bt["balls"] > 0 else 0.0
        bat_list.append({**bt, "sr": sr})

    bowl_list = []
    for bw in bowling_stats.values():
        econ = round((bw["runs_conceded"] / bw["legal_balls"]) * 6, 2) if bw["legal_balls"] > 0 else 0.0
        bowl_list.append(
            {
                "name": bw["name"],
                "wickets": bw["wickets"],
                "runs": bw["runs_conceded"],
                "runs_conceded": bw["runs_conceded"],
                "legal_balls": bw["legal_balls"],
                "overs": format_overs(bw["legal_balls"]),
                "maidens": bw["maidens"],
                "wides": bw["wides"],
                "no_balls": bw["no_balls"],
                "econ": econ,
            }
        )

    return {
        "inning": f"{batting_team} Inning {innings}",
        "innings_number": innings,
        "batting": bat_list,
        "bowling": bowl_list,
        "extras": extras_breakdown,
        "totals": {
            "runs": total_runs,
            "wickets": total_wickets,
            "overs": format_overs(total_legal),
            "run_rate": calculate_run_rate(total_runs, total_legal),
        },
        "fall_of_wickets": [],
        "partnerships": [],
    }


def build_match_state(db, match: Match) -> dict:
    """Single authoritative match-state snapshot computed strictly from stored deliveries."""
    all_balls = (
        db.query(Ball)
        .filter(Ball.match_id == match.id)
        .order_by(Ball.seq.asc())
        .all()
    )
    balls = [b for b in all_balls if b.innings == match.current_innings]
    batsmen_order = BATSMEN_T1 if match.current_innings == 1 else BATSMEN_T2
    batting_team = match.team1 if match.current_innings == 1 else match.team2
    bowling_team = match.team2 if match.current_innings == 1 else match.team1

    innings_scorecards = []
    for inn_num in sorted({b.innings for b in all_balls}):
        inn_balls = [b for b in all_balls if b.innings == inn_num]
        inn_team = match.team1 if inn_num == 1 else match.team2
        innings_scorecards.append(_compute_innings_scorecard(inn_balls, inn_num, inn_team))

    current_sc = _compute_innings_scorecard(balls, match.current_innings, batting_team)
    bat_list = current_sc["batting"]
    bowl_list = current_sc["bowling"]
    extras_total = current_sc["extras"]["total"]
    bat_list_sorted = sorted(bat_list, key=lambda x: (-x["runs"], x["balls"]))
    bowl_list_sorted = sorted(bowl_list, key=lambda x: (-x["wickets"], x["runs_conceded"]))

    striker_idx = min(match.wickets, len(batsmen_order) - 1)
    non_striker_idx = min(match.wickets + 1, len(batsmen_order) - 1)
    last_ball = balls[-1] if balls else None
    balls_remaining = max(0, 120 - match.legal_balls)
    runs_needed = max(0, match.target - match.runs) if match.target is not None else None
    required_run_rate = (
        round((runs_needed / balls_remaining) * 6, 2)
        if match.target is not None and balls_remaining > 0
        else None
    )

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
        "required_run_rate": required_run_rate,
        "balls_remaining": balls_remaining,
        "runs_needed": runs_needed,
        "target": match.target,
        "extras": extras_total,
        "extras_breakdown": current_sc["extras"],
        "striker": batsmen_order[striker_idx],
        "non_striker": batsmen_order[non_striker_idx] if non_striker_idx != striker_idx else None,
        "current_bowler": last_ball.bowler if last_ball else None,
        "last_seq": match.last_seq,
        "total_deliveries": len(balls),
        "top_scorer": bat_list_sorted[0] if bat_list_sorted else None,
        "top_bowler": bowl_list_sorted[0] if bowl_list_sorted else None,
        "batting_stats": bat_list,
        "bowling_stats": bowl_list,
        "innings_scorecards": innings_scorecards,
        "last_six": [ball_to_dict(b) for b in balls[-6:]],
    }


async def _generate_and_persist_commentary(ball_id: int, ball_payload: dict, match_id: str, manager: ConnectionManager):
    commentary = await asyncio.to_thread(generate_ball_commentary, ball_payload)
    db = SessionLocal()
    try:
        ball = db.query(Ball).filter(Ball.id == ball_id).first()
        if ball:
            ball.commentary = commentary
            db.commit()
    finally:
        db.close()

    await manager.broadcast(
        match_id,
        {
            "type": "commentary",
            "matchId": match_id,
            "seq": ball_payload["seq"],
            "commentary": commentary,
        },
    )


def _build_innings_summary_highlights(db, match_id: str, innings: int) -> list[str]:
    """G2: Generate 3 grounded highlights strictly from stored balls of the finished innings."""
    balls = (
        db.query(Ball)
        .filter(Ball.match_id == match_id, Ball.innings == innings)
        .order_by(Ball.seq.asc())
        .all()
    )
    if not balls:
        return []
    total_runs = sum(b.total_runs for b in balls)
    total_wkts = sum(1 for b in balls if b.is_wicket)
    legal_balls = sum(1 for b in balls if b.is_legal)
    bat = defaultdict(int)
    bowl = defaultdict(lambda: {"w": 0, "r": 0})
    fours = sum(1 for b in balls if b.runs_off_bat == 4)
    sixes = sum(1 for b in balls if b.runs_off_bat == 6)
    for b in balls:
        bat[b.batsman] += b.runs_off_bat
        if b.extra_type not in ("bye", "leg-bye"):
            bowl[b.bowler]["r"] += b.total_runs
        if b.is_wicket and b.wicket_type != "run out":
            bowl[b.bowler]["w"] += 1
    top_bat = max(bat.items(), key=lambda x: x[1]) if bat else ("N/A", 0)
    top_bowl = max(bowl.items(), key=lambda x: (x[1]["w"], -x[1]["r"])) if bowl else ("N/A", {"w": 0, "r": 0})
    return [
        f"Innings {innings} finished at {total_runs}/{total_wkts} in {format_overs(legal_balls)} overs ({fours} fours, {sixes} sixes).",
        f"Top scorer: {top_bat[0]} with {top_bat[1]} runs.",
        f"Pick of the bowlers: {top_bowl[0]} ({top_bowl[1]['w']}/{top_bowl[1]['r']}).",
    ]


async def advance_match_one_ball(match_id: str, manager: ConnectionManager) -> dict | None:
    lock = _match_locks[match_id]
    async with lock:
        db = SessionLocal()
        try:
            match = db.query(Match).filter(Match.id == match_id).first()
            if not match:
                return None

            # Reset/transition if previous ball finished innings or chase completed
            match_reset = False
            innings_summary = None
            chase_won = bool(match.current_innings == 2 and match.target is not None and match.runs >= match.target)
            if match.legal_balls >= 120 or match.wickets >= 10 or chase_won:
                finished_inn = match.current_innings
                highlights = _build_innings_summary_highlights(db, match_id, finished_inn)
                if highlights:
                    innings_summary = {
                        "type": "innings_summary",
                        "matchId": match_id,
                        "innings": finished_inn,
                        "highlights": highlights,
                    }
                if match.current_innings == 1:
                    match.target = match.runs + 1
                    match.current_innings = 2
                    match.runs = 0
                    match.wickets = 0
                    match.legal_balls = 0
                else:
                    # Clear previous match's balls while keeping last_seq strictly increasing
                    db.query(Ball).filter(Ball.match_id == match_id).delete(synchronize_session=False)
                    match.current_innings = 1
                    match.target = None
                    match.runs = 0
                    match.wickets = 0
                    match.legal_balls = 0
                    match_reset = True

            innings = match.current_innings
            batsmen = BATSMEN_T1 if innings == 1 else BATSMEN_T2
            bowlers = BOWLERS_T2 if innings == 1 else BOWLERS_T1

            batsman_idx = min(match.wickets, len(batsmen) - 1)
            batsman = batsmen[batsman_idx]
            over_num = (match.legal_balls // 6) + 1
            bowler = bowlers[(over_num - 1) % len(bowlers)]

            roll = random.random()
            is_legal = True
            extra_type = None
            extras = 0
            runs_off_bat = 0
            is_wicket = False
            wicket_type = None

            if roll < 0.08:
                is_legal = False
                if random.random() < 0.7:
                    extra_type = "wide"
                    extras = 1
                else:
                    extra_type = "no-ball"
                    extras = 1
                    runs_off_bat = random.choices([0, 1, 4, 6], weights=[50, 25, 15, 10])[0]
            elif roll < 0.11:
                # Byes and leg-byes are legal deliveries; runs go to extras, NOT batter
                is_legal = True
                extra_type = random.choice(["bye", "leg-bye"])
                extras = random.choices([1, 2, 4], weights=[65, 20, 15])[0]
            else:
                outcome = random.choices(
                    ["0", "1", "2", "3", "4", "6", "W"],
                    weights=[32, 35, 10, 2, 11, 5, 5],
                )[0]
                if outcome == "W":
                    is_wicket = True
                    wicket_type = random.choice(["bowled", "caught", "lbw", "run out"])
                else:
                    runs_off_bat = int(outcome)

            total_runs = runs_off_bat + extras
            if is_legal:
                match.legal_balls += 1
                ball_in_over = ((match.legal_balls - 1) % 6) + 1
            else:
                ball_in_over = (match.legal_balls % 6) + 1

            match.runs += total_runs
            if is_wicket:
                match.wickets += 1
            match.last_seq += 1

            score_overs = format_overs(match.legal_balls)
            run_rate = calculate_run_rate(match.runs, match.legal_balls)

            ball = Ball(
                match_id=match_id,
                seq=match.last_seq,
                innings=innings,
                over=over_num,
                ball_in_over=ball_in_over,
                batsman=batsman,
                bowler=bowler,
                runs_off_bat=runs_off_bat,
                extras=extras,
                extra_type=extra_type,
                total_runs=total_runs,
                is_legal=is_legal,
                is_wicket=is_wicket,
                wicket_type=wicket_type,
                commentary=None,
                score_runs=match.runs,
                score_wickets=match.wickets,
                score_overs=score_overs,
                run_rate=run_rate,
            )
            db.add(ball)
            db.flush()

            # Score predictions if this legal ball completed the over
            scored_over = None
            if is_legal and match.legal_balls % 6 == 0:
                scored_over = over_num
                over_runs = (
                    db.query(func.coalesce(func.sum(Ball.total_runs), 0))
                    .filter(Ball.match_id == match_id, Ball.innings == innings, Ball.over == scored_over)
                    .scalar()
                )
                pending = (
                    db.query(Prediction)
                    .filter(
                        Prediction.match_id == match_id,
                        Prediction.innings == innings,
                        Prediction.over == scored_over,
                        Prediction.is_scored.is_(False),
                    )
                    .all()
                )
                for pred in pending:
                    pred.actual_runs = int(over_runs)
                    pred.points_awarded = score_prediction(pred.bucket, int(over_runs))
                    pred.is_scored = True

            db.commit()
            db.refresh(ball)
            payload = ball_to_dict(ball)
        finally:
            db.close()

    # Broadcast innings summary (G2), reset (if new match cycle began), then ball immediately
    if innings_summary:
        await manager.broadcast(match_id, innings_summary)
    if match_reset:
        await manager.broadcast(
            match_id,
            {"type": "match_reset", "matchId": match_id, "innings": 1, "seq": payload["seq"]},
        )
    await manager.broadcast(match_id, payload)
    if scored_over is not None:
        await manager.broadcast(
            match_id,
            {"type": "over_complete", "matchId": match_id, "innings": payload["innings"], "over": scored_over},
        )
    asyncio.create_task(_generate_and_persist_commentary(payload["id"], payload, match_id, manager))
    return payload
