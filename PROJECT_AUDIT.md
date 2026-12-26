# Krikbuzz Live — Project Audit

## Architecture Overview
- **Frontend:** React 18 + Vite + Tailwind CSS v4 + Three.js / React Three Fiber (`StadiumScene`, `AIOrbScene` lazy-loaded) + Framer Motion + Recharts + Lucide icons + PWA (`manifest.json`, `sw.js`).
- **Backend:** FastAPI + SQLAlchemy + SQLite (WAL mode) + Native WebSockets + Argon2 (`pwdlib`) + JWT (`python-jose`) + Groq AI integration (with deterministic grounded fallbacks).
- **External Provider:** CricketData.org v1 (`currentMatches`, `matches`, `match_info`, `match_scorecard`) with 15-min TTL, SQLite-persisted cache, 30s refresh cooldown, single-flight `asyncio.Lock`, and persisted circuit-breaker cooldown.

## Required Contract Status
| Endpoint | Status |
| :--- | :--- |
| `GET /api/health` | Passing (`{"status": "ok"}`) |
| `POST /api/auth/signup` | Passing (Argon2 + JWT, `fan` role enforced server-side) |
| `POST /api/auth/login` | Passing (401 on bad credentials) |
| `GET /api/matches` | Passing (always-live `demo` match active) |
| `GET /api/matches/:id/balls?since=<seq>` | Passing (strictly increasing `seq`) |
| `WS /ws?matchId=<id>&since=<seq>` | Passing (subscribe-before-DB replay, 50 clients < 1s) |
| `POST /api/matches/:id/predictions` | Passing (`0-5`, `6-10`, `11+`, locked on over start, unique DB constraint) |
| `GET /api/matches/:id/leaderboard` | Passing (server-calculated from SQLite records) |
| `POST /api/matches/:id/chat` | Passing (5/10s rate limit → `429`, AI + rule moderation → `422`) |
| `POST /api/matches/:id/ask` | Passing (grounded strictly in SQLite / official scorecard) |
| `POST /api/matches/:id/simulate` | Passing (admin-only: `401` unauth, `403` fan, `200` admin) |

## Severity Summary
- **Critical (0 open):** All P0 scoring, replay-race, and secret-exposure issues resolved.
- **High (0 open):** Stale demo leaderboard row cleaned; pending predictions accurately shown with `0` points.
- **Medium (external dependency):** CricketData.org free tier enforces a 100 hits/day quota and temporary cooldowns; handled gracefully via persisted SQLite cache + circuit breaker.
