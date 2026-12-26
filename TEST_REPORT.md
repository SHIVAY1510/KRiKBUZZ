# Test Report

## Automated Backend & Load Tests (`pytest`)
- **Result:** **17/17 PASSED** in `8.35s`
- Suites:
  - `tests/test_api_and_security.py` (7 tests): health, cricket math, signup/login/RBAC, `since=` replay, prediction locking/duplicates/leaderboard, chat 422 moderation & 429 rate limit, AI grounding.
  - `tests/test_real_matches.py` (5 tests): GMT→IST parsing & bad dates, categorization invariants, missing score/teamInfo handling, global leaderboard auth, SQLite cooldown persistence across memory reset.
  - `tests/test_scoring_invariants.py` (4 tests): 30-delivery invariants, `13.6`/`14.0` notation, byes/leg-byes/run-outs, `/ask` consistency.
  - `tests/test_websocket_load.py` (1 test): **50 simultaneous WebSocket clients** receiving live balls within **< 1.0 second** + reconnect replay.

## Frontend Unit & Build Tests
- **Smart Search unit tests (`matchSearch.js`):** **7/7 PASSED**
- **Production build (`npm run build`):** **PASS**

## Not Load-Tested
- **100,000 concurrent fans:** Not load-tested locally. At that scale, SQLite single-writer lock and single-process in-memory WebSocket fan-out would bottleneck first; migrate to pooled PostgreSQL + Redis Pub/Sub across horizontally scaled workers.
