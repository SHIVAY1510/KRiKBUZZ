import os
import sys
from datetime import datetime, timezone

BACKEND_DIR = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", "backend"))
sys.path.insert(0, BACKEND_DIR)

os.environ["DATABASE_URL"] = "sqlite:///./test_real_matches.db"
os.environ["SIMULATOR_INTERVAL_SECONDS"] = "60"

from live_scores import _classify_match, _format_ist, _normalize_cricapi_match, _parse_gmt_datetime  # noqa: E402


def test_parse_gmt_and_bad_date():
    dt = _parse_gmt_datetime("2026-12-25T06:30:00")
    assert dt is not None
    assert dt.tzinfo == timezone.utc
    assert "IST" in _format_ist(dt)
    assert _parse_gmt_datetime("not-a-date") is None
    assert _format_ist(None, "2026-12-25") == "2026-12-25"


def test_match_categorization_never_marks_completed_live():
    now = datetime(2026, 12, 25, 14, 0, tzinfo=timezone.utc)

    completed = {
        "matchStarted": True,
        "matchEnded": True,
        "status": "Thailand won by 5 wkts",
        "dateTimeGMT": "2026-12-25T06:30:00",
    }
    assert _classify_match(completed, now) == "recent"

    upcoming = {
        "matchStarted": False,
        "matchEnded": False,
        "status": "Match not started",
        "dateTimeGMT": "2026-12-29T06:00:00",
    }
    assert _classify_match(upcoming, now) == "upcoming"

    live = {
        "matchStarted": True,
        "matchEnded": False,
        "status": "India opt to bat",
        "score": [{"inning": "India Inning 1", "r": 45, "w": 1, "o": 5.2}],
        "dateTimeGMT": "2026-12-25T13:00:00",
    }
    assert _classify_match(live, now) == "live"


def test_normalize_handles_missing_score_and_teaminfo():
    now = datetime(2026, 12, 25, 14, 0, tzinfo=timezone.utc)
    raw = {"id": "m1", "name": "Team A vs Team B", "matchStarted": False, "matchEnded": False}
    norm = _normalize_cricapi_match(raw, now)
    assert norm["id"] == "m1"
    assert norm["category"] == "upcoming"
    assert norm["score"] == []
    assert norm["team_info"] == []
    assert norm["source"] == "cricapi"


def test_global_leaderboard_and_predictions_auth():
    from fastapi.testclient import TestClient
    import main  # noqa: E402

    with TestClient(main.app) as c:
        lb = c.get("/api/leaderboard")
        assert lb.status_code == 200
        assert "leaderboard" in lb.json()

        # Unauthenticated requests are blocked with 401
        assert c.get("/api/predictions/me").status_code == 401
        assert c.post("/api/matches/some-match/predict-winner", json={"predicted_winner": "India"}).status_code == 401


def test_persisted_cooldown_survives_memory_reset():
    import time
    import live_scores as ls
    from database import SessionLocal
    from models import CachedScorecard

    db = SessionLocal()
    try:
        until = ls._set_persisted_cooldown(60.0)
        assert until > time.time()
        # Simulate process restart by clearing in-memory cooldown
        ls._provider_cooldown_until = 0.0
        restored = ls._get_persisted_cooldown_until()
        assert restored > time.time()
        assert abs(restored - until) < 1.0
    finally:
        ls._provider_cooldown_until = 0.0
        db.query(CachedScorecard).filter(CachedScorecard.match_id == ls._COOLDOWN_DB_KEY).delete(
            synchronize_session=False
        )
        db.commit()
        db.close()
