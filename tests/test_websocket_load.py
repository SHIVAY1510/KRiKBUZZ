import asyncio
import json
import os
import sys
import threading
import time

import httpx
import uvicorn
import websockets

BACKEND_DIR = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", "backend"))
sys.path.insert(0, BACKEND_DIR)


def test_50_ws_clients_and_reconnect_replay():
    os.environ["DATABASE_URL"] = "sqlite:///./test_ws_krikbuzz.db"
    os.environ["SIMULATOR_INTERVAL_SECONDS"] = "60"
    os.environ["ENABLE_DEMO_SIMULATOR"] = "true"
    test_admin_email = os.environ["ADMIN_EMAIL"] = "test-admin@example.com"
    test_admin_password = os.environ["ADMIN_PASSWORD"] = "test-only-dummy-pw-987654"

    db_path = os.path.join(BACKEND_DIR, "test_ws_krikbuzz.db")
    if os.path.exists(db_path):
        os.remove(db_path)

    import main  # noqa: E402

    config = uvicorn.Config(main.app, host="127.0.0.1", port=8019, log_level="warning")
    server = uvicorn.Server(config)
    thread = threading.Thread(target=server.run, daemon=True)
    thread.start()

    # Wait for server to be ready
    base_http = "http://127.0.0.1:8019"
    for _ in range(40):
        try:
            r = httpx.get(f"{base_http}/api/health", timeout=1.0)
            if r.status_code == 200:
                break
        except Exception:
            time.sleep(0.2)
    else:
        server.should_exit = True
        raise RuntimeError("Test server did not start in time")

    async def run_load():
        async with httpx.AsyncClient() as http:
            login_res = await http.post(
                f"{base_http}/api/auth/login",
                json={"email": test_admin_email, "password": test_admin_password},
            )
            admin_token = login_res.json()["token"]
            headers = {"Authorization": f"Bearer {admin_token}"}

            # Connect 50 simultaneous clients
            clients = [
                await websockets.connect("ws://127.0.0.1:8019/ws?matchId=demo&since=0")
                for _ in range(50)
            ]
            try:
                t0 = time.perf_counter()
                sim_res = await http.post(f"{base_http}/api/matches/demo/simulate", headers=headers)
                assert sim_res.status_code == 200
                expected_seq = sim_res.json()["ball"]["seq"]

                async def wait_for_ball(ws):
                    while True:
                        raw = await asyncio.wait_for(ws.recv(), timeout=1.0)
                        msg = json.loads(raw)
                        if msg.get("type") == "ball" and msg.get("seq") == expected_seq:
                            return msg

                results = await asyncio.gather(*(wait_for_ball(ws) for ws in clients))
                elapsed = time.perf_counter() - t0
                assert len(results) == 50
                assert elapsed < 1.0, f"50-client fanout took {elapsed:.3f}s (>1.0s)"
            finally:
                await asyncio.gather(*(ws.close() for ws in clients))

            # Simulate 2 more balls while disconnected, then reconnect with since=expected_seq
            b_next1 = (await http.post(f"{base_http}/api/matches/demo/simulate", headers=headers)).json()["ball"]
            b_next2 = (await http.post(f"{base_http}/api/matches/demo/simulate", headers=headers)).json()["ball"]

            async with websockets.connect(f"ws://127.0.0.1:8019/ws?matchId=demo&since={expected_seq}") as ws_reconn:
                replayed = []
                while len(replayed) < 2:
                    msg = json.loads(await asyncio.wait_for(ws_reconn.recv(), timeout=2.0))
                    if msg.get("type") == "ball":
                        replayed.append(msg["seq"])
                assert replayed == [b_next1["seq"], b_next2["seq"]]

    try:
        asyncio.run(run_load())
    finally:
        server.should_exit = True
        thread.join(timeout=5)
        main.engine.dispose()
        if os.path.exists(db_path):
            os.remove(db_path)
