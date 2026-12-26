import asyncio
import json
import os
import sys
import time
from unittest.mock import AsyncMock, patch

sys.path.insert(0, os.path.abspath(os.path.join(os.path.dirname(__file__), "..", "backend")))
os.environ.setdefault("SECRET_KEY", "test-secret-key-for-pytest-only-do-not-use-in-prod-123456")

import live_scores
import main
import simulator
from models import Ball, Match


def test_normalize_inning_alternate_fields_and_derived_totals():
    raw_inn = {
        "inning": "Team A Inning 1",
        "batting": [
            {
                "batsman": {"name": "A. Batter"},
                "r": 50,
                "b": 25,
                "4s": 6,
                "6s": 2,
                "dismissal-text": "not out",
            },
            {
                "player": "B. Batter",
                "runs": 18,
                "balls": 12,
                "fours": 2,
                "sixes": 0,
                "dismissal": "c X b Y",
            },
        ],
        "bowling": [
            {
                "bowler": {"name": "Y. Bowler"},
                "o": "3.0",
                "m": 1,
                "r": 18,
                "w": 1,
                "wd": 2,
                "nb": 1,
            }
        ],
    }
    norm = live_scores._normalize_inning(raw_inn, 0)
    assert len(norm["batting"]) == 2
    assert norm["batting"][0]["name"] == "A. Batter"
    assert norm["batting"][0]["is_not_out"] is True
    assert norm["batting"][0]["sr"] == 200.0
    assert norm["batting"][1]["name"] == "B. Batter"
    assert norm["batting"][1]["is_not_out"] is False
    assert norm["batting"][1]["sr"] == 150.0
    assert norm["bowling"][0]["maidens"] == 1
    assert norm["bowling"][0]["wides"] == 2
    assert norm["bowling"][0]["no_balls"] == 1
    assert norm["bowling"][0]["econ"] == 6.0
    assert norm["extras"]["w"] == 2
    assert norm["extras"]["nb"] == 1
    assert norm["extras"]["total"] == 3
    assert norm["totals"]["runs"] == 71  # 50 + 18 + 3 extras
    assert norm["totals"]["wickets"] == 1


def test_scorecard_rate_limited_sets_cooldown_and_never_fabricates():
    live_scores._scorecard_cache.clear()
    live_scores._provider_cooldown_until = 0.0
    with (
        patch.object(live_scores, "_load_db_payload", return_value=None),
        patch.object(live_scores, "_save_db_payload"),
        patch.object(
            live_scores,
            "_get_json_with_retry",
            new=AsyncMock(return_value=(200, {"status": "failure", "reason": "Blocked for 15 minutes"}, None)),
        ),
        patch.object(live_scores.settings, "cricapi_key", "dummy-test-key"),
    ):
        res = asyncio.run(live_scores.get_real_match_scorecard("rate-limit-match"))
        assert res["scorecard_status"] == "rate_limited"
        assert res["scorecard"] == []
        assert res["cooldown_remaining_seconds"] > 0
        assert live_scores._provider_cooldown_until > time.time()
    live_scores._provider_cooldown_until = 0.0


def test_http_429_respects_retry_after_and_preserves_stale_cache():
    live_scores._scorecard_cache.clear()
    live_scores._provider_cooldown_until = 0.0
    stale_payload = {
        "id": "stale-1",
        "name": "Live Match",
        "status": "In progress",
        "fetched_at_epoch": time.time() - 3600,  # expired for live match
        "scorecard": [
            {
                "inning": "Team A Inning 1",
                "batting": [{"name": "Bat1", "runs": 30, "balls": 20, "fours": 4, "sixes": 0, "sr": 150.0, "dismissal": "not out"}],
                "bowling": [],
                "extras": {},
                "totals": {},
            }
        ],
    }
    with (
        patch.object(live_scores, "_load_db_payload", return_value=stale_payload),
        patch.object(live_scores, "_save_db_payload"),
        patch.object(
            live_scores,
            "_get_json_with_retry",
            new=AsyncMock(return_value=(429, {"status": "failure", "reason": "Too many requests"}, "240")),
        ),
        patch.object(live_scores.settings, "cricapi_key", "dummy-test-key"),
    ):
        res = asyncio.run(live_scores.get_real_match_scorecard("stale-1"))
        # Stale cached scorecard MUST still be returned during 429 cooldown
        assert res["scorecard_status"] == "available"
        assert res["is_stale"] is True
        assert res["refresh_status"] == "rate_limited"
        assert len(res["scorecard"][0]["batting"]) == 1
        assert 180 <= res["cooldown_remaining_seconds"] <= 245
    live_scores._provider_cooldown_until = 0.0


def test_concurrent_scorecard_requests_are_deduplicated():
    live_scores._scorecard_cache.clear()
    live_scores._provider_cooldown_until = 0.0
    call_count = 0

    async def slow_provider(_url, _params):
        nonlocal call_count
        call_count += 1
        await asyncio.sleep(0.05)
        return (
            200,
            {
                "status": "success",
                "data": {
                    "id": "dedup-1",
                    "name": "Dedup Match",
                    "scorecard": [
                        {
                            "inning": "Team A Inning 1",
                            "batting": [{"batsman": {"name": "Opener"}, "r": 12, "b": 8}],
                            "bowling": [],
                        }
                    ],
                },
            },
            None,
        )

    async def run_five():
        return await asyncio.gather(*[live_scores.get_real_match_scorecard("dedup-1") for _ in range(5)])

    with (
        patch.object(live_scores, "_load_db_payload", return_value=None),
        patch.object(live_scores, "_save_db_payload"),
        patch.object(live_scores, "_get_persisted_cooldown_until", return_value=0.0),
        patch.object(live_scores, "_get_json_with_retry", side_effect=slow_provider),
        patch.object(live_scores.settings, "cricapi_key", "dummy-test-key"),
    ):
        results = asyncio.run(run_five())
        assert call_count == 1
        assert all(r["scorecard_status"] == "available" for r in results)


def test_scorecard_unavailable_from_provider():
    live_scores._scorecard_cache.clear()
    live_scores._provider_cooldown_until = 0.0
    with (
        patch.object(live_scores, "_load_db_payload", return_value=None),
        patch.object(live_scores, "_get_persisted_cooldown_until", return_value=0.0),
        patch.object(
            live_scores,
            "_get_json_with_retry",
            new=AsyncMock(return_value=(200, {"status": "success", "data": {"id": "empty-1", "scorecard": []}}, None)),
        ),
        patch.object(live_scores.settings, "cricapi_key", "dummy-test-key"),
    ):
        res = asyncio.run(live_scores.get_real_match_scorecard("empty-1"))
        assert res["scorecard_status"] == "unavailable_from_provider"
        assert res["scorecard"] == []


def test_scorecard_hydrates_from_sqlite_before_external_api():
    live_scores._scorecard_cache.clear()
    live_scores._provider_cooldown_until = 0.0
    cached_payload = {
        "id": "cached-1",
        "name": "Cached Match",
        "status": "Won",
        "match_winner": "Team A",
        "scorecard": [
            {
                "inning": "Team A Inning 1",
                "batting": [{"name": "P1", "runs": 42, "balls": 30, "fours": 4, "sixes": 1, "sr": 140.0, "dismissal": "not out"}],
                "bowling": [{"name": "B1", "overs": "4", "maidens": 0, "runs": 24, "wickets": 2, "wides": 1, "no_balls": 0, "econ": 6.0}],
                "extras": {},
                "totals": {},
            }
        ],
    }
    mock_http = AsyncMock()
    with (
        patch.object(live_scores, "_load_db_payload", return_value=cached_payload),
        patch.object(live_scores, "_get_json_with_retry", new=mock_http),
        patch.object(live_scores.settings, "cricapi_key", "dummy-test-key"),
    ):
        res = asyncio.run(live_scores.get_real_match_scorecard("cached-1"))
        assert mock_http.call_count == 0
        assert res["scorecard_status"] == "available"
        assert res["is_cached"] is True
        assert res["scorecard"][0]["totals"]["runs"] == 43  # 42 + 1 wide from bowler
        assert res["scorecard"][0]["batting"][0]["is_not_out"] is True


def test_demo_match_build_state_tracks_maidens_wides_noballs_and_multiple_innings():
    db = main.SessionLocal()
    try:
        m = db.query(Match).filter(Match.id == "sc-test-demo").first()
        if m:
            db.query(Ball).filter(Ball.match_id == "sc-test-demo").delete()
            db.delete(m)
            db.commit()
        m = Match(
            id="sc-test-demo",
            title="Test Match",
            team1="India",
            team2="Australia",
            team1_short="IND",
            team2_short="AUS",
            status="live",
            current_innings=2,
            runs=4,
            wickets=0,
            legal_balls=1,
            target=2,
            last_seq=10,
        )
        db.add(m)
        db.flush()
        # Innings 1: 6 dot balls (1 maiden) + 1 wide
        for i in range(1, 7):
            db.add(Ball(
                match_id="sc-test-demo", seq=i, innings=1, over=1, ball_in_over=i,
                batsman="R. Sharma", bowler="M. Starc", runs_off_bat=0, extras=0, extra_type=None,
                total_runs=0, is_legal=True, is_wicket=False, score_runs=0, score_wickets=0,
                score_overs=f"0.{i}", run_rate=0.0,
            ))
        db.add(Ball(
            match_id="sc-test-demo", seq=7, innings=1, over=2, ball_in_over=1,
            batsman="R. Sharma", bowler="P. Cummins", runs_off_bat=0, extras=1, extra_type="wide",
            total_runs=1, is_legal=False, is_wicket=False, score_runs=1, score_wickets=0,
            score_overs="1.0", run_rate=1.0,
        ))
        # Innings 2: 1 boundary
        db.add(Ball(
            match_id="sc-test-demo", seq=8, innings=2, over=1, ball_in_over=1,
            batsman="T. Head", bowler="J. Bumrah", runs_off_bat=4, extras=0, extra_type=None,
            total_runs=4, is_legal=True, is_wicket=False, score_runs=4, score_wickets=0,
            score_overs="0.1", run_rate=24.0,
        ))
        db.commit()

        state = simulator.build_match_state(db, m)
        assert len(state["innings_scorecards"]) == 2
        inn1 = state["innings_scorecards"][0]
        inn2 = state["innings_scorecards"][1]
        starc = next(bw for bw in inn1["bowling"] if bw["name"] == "M. Starc")
        cummins = next(bw for bw in inn1["bowling"] if bw["name"] == "P. Cummins")
        assert starc["maidens"] == 1
        assert cummins["wides"] == 1
        assert inn1["extras"]["w"] == 1
        assert inn1["totals"]["runs"] == 1
        assert inn2["batting"][0]["name"] == "T. Head"
        assert inn2["batting"][0]["runs"] == 4
        assert inn2["batting"][0]["fours"] == 1
        assert inn2["totals"]["runs"] == 4
    finally:
        db.query(Ball).filter(Ball.match_id == "sc-test-demo").delete()
        db.query(Match).filter(Match.id == "sc-test-demo").delete()
        db.commit()
        db.close()
