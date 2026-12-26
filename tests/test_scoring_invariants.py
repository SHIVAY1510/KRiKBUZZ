import os
import sys

import pytest
from fastapi.testclient import TestClient

BACKEND_DIR = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", "backend"))
sys.path.insert(0, BACKEND_DIR)

os.environ["DATABASE_URL"] = "sqlite:///./test_invariants.db"
os.environ["SIMULATOR_INTERVAL_SECONDS"] = "60"
os.environ["ENABLE_DEMO_SIMULATOR"] = "true"
TEST_ADMIN_EMAIL = os.environ["ADMIN_EMAIL"] = "test-admin@example.com"
TEST_ADMIN_PASSWORD = os.environ["ADMIN_PASSWORD"] = "test-only-dummy-pw-987654"

import main  # noqa: E402
from simulator import ball_label, build_match_state, calculate_run_rate, format_overs  # noqa: E402


@pytest.fixture(scope="module")
def client():
    db_path = os.path.join(BACKEND_DIR, "test_invariants.db")
    if os.path.exists(db_path):
        os.remove(db_path)
    with TestClient(main.app) as c:
        yield c
    main.engine.dispose()
    if os.path.exists(db_path):
        os.remove(db_path)


def test_scoring_invariants_across_30_deliveries(client):
    admin_token = client.post(
        "/api/auth/login", json={"email": TEST_ADMIN_EMAIL, "password": TEST_ADMIN_PASSWORD}
    ).json()["token"]
    headers = {"Authorization": f"Bearer {admin_token}"}

    # Simulate 30 deliveries (includes legal, wides/no-balls, wickets)
    seqs = []
    for _ in range(30):
        res = client.post("/api/matches/demo/simulate", headers=headers)
        assert res.status_code == 200
        seqs.append(res.json()["ball"]["seq"])

    # Strictly increasing unique sequence numbers
    assert seqs == sorted(set(seqs))

    match = client.get("/api/matches/demo").json()["match"]
    balls = client.get("/api/matches/demo/balls?since=0").json()["balls"]

    # Filter to current innings (handles rare case of 10 wickets rolling to inn 2)
    cur_balls = [b for b in balls if b["innings"] == match["current_innings"]]

    # 1. Total team runs == batter runs + extras
    batter_runs = sum(b["runs_off_bat"] for b in cur_balls)
    extras = sum(b["extras"] for b in cur_balls)
    total_runs = sum(b["total_runs"] for b in cur_balls)
    assert total_runs == batter_runs + extras
    assert match["runs"] == total_runs

    # 2. Every delivery total_runs == runs_off_bat + extras
    for b in cur_balls:
        assert b["total_runs"] == b["runs_off_bat"] + b["extras"]

    # 3. Wickets match dismissed deliveries
    wickets = sum(1 for b in cur_balls if b["is_wicket"])
    assert match["wickets"] == wickets

    # 4. Legal balls alone increment legal_balls & overs
    legal_balls = sum(1 for b in cur_balls if b["is_legal"])
    assert match["legal_balls"] == legal_balls
    assert match["overs"] == format_overs(legal_balls)

    # 5. No-balls and wides are never marked legal
    for b in cur_balls:
        if b["extra_type"] in ("wide", "no-ball"):
            assert b["is_legal"] is False
        else:
            assert b["is_legal"] is True

    # 6. Run rate uses legal balls
    assert match["run_rate"] == calculate_run_rate(match["runs"], legal_balls)

    # 7. Stored delivery count is realistic (never thousands at a few overs)
    assert len(balls) == 30
    assert len(cur_balls) <= match["legal_balls"] + sum(1 for b in cur_balls if not b["is_legal"])


def test_over_notation_and_completed_over_13_6():
    # Delivery 84 is the 6th legal ball of over 14 -> label "13.6", match overs "14.0"
    assert ball_label(14, 6, True) == "13.6"
    assert format_overs(84) == "14.0"
    # Illegal delivery before 6th ball keeps label starred and never shows .7
    assert ball_label(14, 6, False) == "13.6*"
    assert format_overs(83) == "13.5"


def test_byes_leg_byes_and_run_out_in_authoritative_state(client):
    from database import SessionLocal
    from models import Ball, Match

    db = SessionLocal()
    try:
        m = Match(
            id="unit-bye-test",
            title="Test Match",
            team1="India",
            team2="Australia",
            team1_short="IND",
            team2_short="AUS",
            status="live",
            current_innings=1,
            runs=5,
            wickets=1,
            legal_balls=3,
            last_seq=3,
        )
        db.add(m)
        db.flush()
        db.add_all([
            # Legal bye: +2 team runs, +2 extras, 0 batter runs, 0 bowler runs conceded
            Ball(
                match_id="unit-bye-test", seq=1, innings=1, over=1, ball_in_over=1,
                batsman="R. Sharma", bowler="M. Starc", runs_off_bat=0, extras=2,
                extra_type="bye", total_runs=2, is_legal=True, is_wicket=False,
                score_runs=2, score_wickets=0, score_overs="0.1", run_rate=12.0,
            ),
            # Legal leg-bye: +3 team runs, +3 extras, 0 batter runs, 0 bowler runs conceded
            Ball(
                match_id="unit-bye-test", seq=2, innings=1, over=1, ball_in_over=2,
                batsman="R. Sharma", bowler="M. Starc", runs_off_bat=0, extras=3,
                extra_type="leg-bye", total_runs=3, is_legal=True, is_wicket=False,
                score_runs=5, score_wickets=0, score_overs="0.2", run_rate=15.0,
            ),
            # Run out: team wicket increments, bowler NOT credited with wicket
            Ball(
                match_id="unit-bye-test", seq=3, innings=1, over=1, ball_in_over=3,
                batsman="R. Sharma", bowler="M. Starc", runs_off_bat=0, extras=0,
                extra_type=None, total_runs=0, is_legal=True, is_wicket=True,
                wicket_type="run out", score_runs=5, score_wickets=1, score_overs="0.3", run_rate=10.0,
            ),
        ])
        db.commit()

        state = build_match_state(db, m)
        assert state["runs"] == 5
        assert state["extras"] == 5
        assert state["legal_balls"] == 3
        assert state["overs"] == "0.3"
        assert state["wickets"] == 1
        assert state["batting_stats"][0]["runs"] == 0  # Byes/leg-byes excluded from batter runs
        assert state["batting_stats"][0]["balls"] == 3
        assert state["bowling_stats"][0]["runs_conceded"] == 0  # Byes/leg-byes excluded from bowler
        assert state["bowling_stats"][0]["wickets"] == 0  # Run out excluded from bowler
    finally:
        db.query(Ball).filter(Ball.match_id == "unit-bye-test").delete(synchronize_session=False)
        db.query(Match).filter(Match.id == "unit-bye-test").delete(synchronize_session=False)
        db.commit()
        db.close()


def test_ask_matches_current_innings_stats(client):
    match = client.get("/api/matches/demo").json()["match"]
    balls = client.get("/api/matches/demo/balls?since=0").json()["balls"]
    cur_balls = [b for b in balls if b["innings"] == match["current_innings"]]

    if cur_balls:
        ask = client.post("/api/matches/demo/ask", json={"question": "What is the current run rate?"})
        assert ask.status_code == 200
        assert str(match["run_rate"]) in ask.json()["answer"] or f"{match['run_rate']:.2f}" in ask.json()["answer"]
