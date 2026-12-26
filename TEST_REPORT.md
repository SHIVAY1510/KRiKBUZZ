# TEST_REPORT.md — KRiKBUZZ LIVE

**Date:** `2026-12-26`  
**Production URL Audited:** `https://frontend-production-cfeb7cca.up.railway.app/`

## 1. Automated Backend & Contract Tests (`pytest ..\tests -v`)
**Result: `24/24` PASSED (`15.26s`)**

| Test Suite | Tests | Result |
| --- | --- | --- |
| `test_api_and_security.py` | Health, math helpers, signup/login/RBAC, ball replay, prediction locking & leaderboard, chat 422/429, Ask AI grounding | `7/7` PASSED |
| `test_real_matches.py` | GMT parsing, completed-never-live classification, missing score normalization, global leaderboard/auth, persisted cooldown | `5/5` PASSED |
| `test_scorecard_pipeline.py` | Alternate field normalization, rate-limit cooldown, HTTP 429 `Retry-After` + stale cache, 5-way concurrent dedup, empty scorecard, SQLite-first hydration, demo multi-innings maidens/wides/no-balls | `7/7` PASSED |
| `test_scoring_invariants.py` | 30-delivery invariants, `13.6`/`14.0` notation, byes/leg-byes/run-outs, Ask AI matches current innings | `4/4` PASSED |
| `test_websocket_load.py` | 50 simultaneous WebSocket clients (< 1s fan-out) + reconnect missed-ball replay | `1/1` PASSED |

## 2. Production Build (`npm run build`)
**Result: PASSED (`45.46s`, `3120` modules transformed)**
- Lazy-loaded 3D chunks verified (`AIOrbScene`: `1.68 kB`, `StadiumScene`: `7.69 kB`).

## 3. Live Production Browser Audit (`https://frontend-production-cfeb7cca.up.railway.app/`)
- **Console errors:** `0`
- **Failed HTTP / CORS requests:** `0 / 50` (all HTTP `200`)
- **Homepage (`/`):** `Live Matches (3)`, `Upcoming (4)`, `Recent Results (3)`, `LIVE DEMO` updating every ~2.5s, search/format filters working, 3D hero stadium/ball rendering.
- **Live Test Match (`/match/ss-england-vs-south-africa`):** Full SportScore scorecard live (`11` batters, `6` bowlers, Extras `8`, Total `247/10`), Recharts bar charts rendering, AI Match Centre returning grounded Temba Bavuma answer.
- **Demo Match (`/match/demo`):** Live WebSocket score updates, 2 innings (`India` + `Australia`), `O/M/R/W/Wd/NB/Econ` bowling table, commentary filters, moderated chat, Ask AI grounding.
- **Mobile (`375×812`):** `0` page-level horizontal overflow on `/` and `/match/demo`.

## 4. Security Scan (`git ls-files`)
- **Tracked files:** `71`
- **Sensitive filenames (`.env`, `.db`, `.pem`, `.key`, `venv/`, `node_modules/`, `dist/`):** `0`
- **Secret pattern hits (`google`, `groq`, `sportscore`, `render`, `openai`, `private_key`):** `0`
