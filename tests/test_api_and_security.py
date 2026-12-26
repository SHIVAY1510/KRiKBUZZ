import os
import sys
import uuid

import pytest
from fastapi.testclient import TestClient

BACKEND_DIR = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", "backend"))
sys.path.insert(0, BACKEND_DIR)

# Use isolated test DB, enable dev simulator, and slow simulator interval during unit tests
os.environ["DATABASE_URL"] = "sqlite:///./test_krikbuzz.db"
os.environ["SIMULATOR_INTERVAL_SECONDS"] = "60"
os.environ["ENABLE_DEMO_SIMULATOR"] = "true"
TEST_ADMIN_EMAIL = os.environ["ADMIN_EMAIL"] = "test-admin@example.com"
TEST_ADMIN_PASSWORD = os.environ["ADMIN_PASSWORD"] = "test-only-dummy-pw-987654"

import main  # noqa: E402
from simulator import calculate_run_rate, format_overs, score_prediction  # noqa: E402


@pytest.fixture(scope="module")
def client():
    db_path = os.path.join(BACKEND_DIR, "test_krikbuzz.db")
    if os.path.exists(db_path):
        os.remove(db_path)
    with TestClient(main.app) as c:
        yield c
    main.engine.dispose()
    if os.path.exists(db_path):
        os.remove(db_path)


def test_health(client):
    res = client.get("/api/health")
    assert res.status_code == 200
    assert res.json() == {"status": "ok"}


def test_cricket_math_helpers():
    assert format_overs(0) == "0.0"
    assert format_overs(6) == "1.0"
    assert format_overs(7) == "1.1"
    assert calculate_run_rate(12, 6) == 12.0
    assert calculate_run_rate(0, 0) == 0.0
    assert score_prediction("0-5", 4) == 10
    assert score_prediction("0-5", 8) == 3
    assert score_prediction("0-5", 14) == 0
    assert score_prediction("6-10", 12) == 3
    assert score_prediction("11+", 15) == 10


def test_auth_signup_login_and_admin_rbac(client):
    email = f"fan_{uuid.uuid4().hex[:8]}@example.com"
    res = client.post("/api/auth/signup", json={"email": email, "password": "Password123!", "name": "Test Fan"})
    assert res.status_code == 201
    data = res.json()
    assert "token" in data
    assert data["user"]["role"] == "fan"
    assert "password_hash" not in data["user"]
    fan_token = data["token"]

    # Duplicate email rejected
    dup = client.post("/api/auth/signup", json={"email": email, "password": "Password123!", "name": "Dup"})
    assert dup.status_code == 409

    # Invalid login rejected
    bad = client.post("/api/auth/login", json={"email": email, "password": "wrong"})
    assert bad.status_code == 401

    # Valid login succeeds
    ok = client.post("/api/auth/login", json={"email": email, "password": "Password123!"})
    assert ok.status_code == 200

    # Admin-only simulate endpoint blocks unauthenticated & fan
    assert client.post("/api/matches/demo/simulate").status_code == 401
    assert (
        client.post("/api/matches/demo/simulate", headers={"Authorization": f"Bearer {fan_token}"}).status_code == 403
    )

    # Admin login works and can simulate
    admin_res = client.post("/api/auth/login", json={"email": TEST_ADMIN_EMAIL, "password": TEST_ADMIN_PASSWORD})
    assert admin_res.status_code == 200
    admin_token = admin_res.json()["token"]
    sim = client.post("/api/matches/demo/simulate", headers={"Authorization": f"Bearer {admin_token}"})
    assert sim.status_code == 200
    assert sim.json()["ball"]["seq"] >= 1


def test_ball_sequence_and_since_replay(client):
    admin_token = client.post(
        "/api/auth/login", json={"email": TEST_ADMIN_EMAIL, "password": TEST_ADMIN_PASSWORD}
    ).json()["token"]
    headers = {"Authorization": f"Bearer {admin_token}"}

    b1 = client.post("/api/matches/demo/simulate", headers=headers).json()["ball"]
    b2 = client.post("/api/matches/demo/simulate", headers=headers).json()["ball"]
    assert b2["seq"] == b1["seq"] + 1

    since_res = client.get(f"/api/matches/demo/balls?since={b1['seq']}").json()["balls"]
    assert len(since_res) >= 1
    assert all(b["seq"] > b1["seq"] for b in since_res)


def test_predictions_locking_duplicates_and_leaderboard(client):
    email = f"pred_{uuid.uuid4().hex[:8]}@example.com"
    fan_token = client.post(
        "/api/auth/signup", json={"email": email, "password": "Password123!", "name": "Predictor"}
    ).json()["token"]
    headers = {"Authorization": f"Bearer {fan_token}"}

    # Over 1 has already started from earlier simulate calls -> locked
    locked = client.post("/api/matches/demo/predictions", json={"innings": 1, "over": 1, "bucket": "6-10"}, headers=headers)
    assert locked.status_code == 400

    # Over 5 is open
    p1 = client.post("/api/matches/demo/predictions", json={"innings": 1, "over": 5, "bucket": "6-10"}, headers=headers)
    assert p1.status_code == 201

    # Duplicate prediction for same over blocked
    dup = client.post("/api/matches/demo/predictions", json={"innings": 1, "over": 5, "bucket": "0-5"}, headers=headers)
    assert dup.status_code == 409

    # Leaderboard endpoint returns valid structure
    lb = client.get("/api/matches/demo/leaderboard")
    assert lb.status_code == 200
    assert "leaderboard" in lb.json()


def test_chat_moderation_and_rate_limit(client):
    email = f"chat_{uuid.uuid4().hex[:8]}@example.com"
    fan_token = client.post(
        "/api/auth/signup", json={"email": email, "password": "Password123!", "name": "Chatter"}
    ).json()["token"]
    headers = {"Authorization": f"Bearer {fan_token}"}

    # Abusive message blocked with 422
    abuse = client.post("/api/matches/demo/chat", json={"text": "you are an idiot"}, headers=headers)
    assert abuse.status_code == 422

    # 5 valid messages succeed, 6th within 10s hits 429
    for i in range(5):
        r = client.post("/api/matches/demo/chat", json={"text": f"Go India! #{i}"}, headers=headers)
        assert r.status_code == 201
    rate_limited = client.post("/api/matches/demo/chat", json={"text": "Message 6"}, headers=headers)
    assert rate_limited.status_code == 429


def test_ask_the_match_grounding(client):
    r1 = client.post("/api/matches/demo/ask", json={"question": "Who is the top scorer?"})
    assert r1.status_code == 200
    assert len(r1.json()["answer"]) > 5

    r2 = client.post("/api/matches/demo/ask", json={"question": "What is the stadium weather forecast tomorrow?"})
    assert r2.status_code == 200
    ans = r2.json()["answer"].lower()
    assert "cannot" in ans or "stored match data" in ans or "not" in ans
