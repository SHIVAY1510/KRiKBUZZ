<!-- <p align="center">
  <img src="assets/hero.svg" alt="KRiKBUZZ LIVE — Real-Time 3D Cricket Match Centre" width="100%" />
</p>

<p align="center">
  <strong>Real-time cricket scores, sub-second WebSocket replay, multi-innings scorecards, 3D stadium visuals, predictions, moderated fan chat, and grounded AI match Q&amp;A.</strong>
</p>

<p align="center">
  <a href="https://frontend-production-cfeb7cca.up.railway.app/"><img src="https://img.shields.io/badge/Live_Demo-Railway-0B0D0E?style=for-the-badge&logo=railway&logoColor=white" alt="Live Demo" /></a>
  <a href="https://github.com/SHIVAY1510/KRiKBUZZ"><img src="https://img.shields.io/badge/GitHub-SHIVAY1510%2FKRiKBUZZ-181717?style=for-the-badge&logo=github&logoColor=white" alt="GitHub" /></a>
  <img src="https://img.shields.io/badge/FastAPI-009688?style=for-the-badge&logo=fastapi&logoColor=white" alt="FastAPI" />
  <img src="https://img.shields.io/badge/React_18-20232A?style=for-the-badge&logo=react&logoColor=61DAFB" alt="React 18" />
  <img src="https://img.shields.io/badge/Three.js-000000?style=for-the-badge&logo=threedotjs&logoColor=white" alt="Three.js" />
  <img src="https://img.shields.io/badge/Tailwind_CSS_4-38B2AC?style=for-the-badge&logo=tailwind-css&logoColor=white" alt="Tailwind CSS 4" />
  <a href="./TEST_REPORT.md"><img src="https://img.shields.io/badge/pytest-24%2F24%20passing-19D879?style=for-the-badge" alt="pytest 24/24 passing" /></a>
</p>

## Live Demo

- **Web App (Railway):** [https://frontend-production-cfeb7cca.up.railway.app/](https://frontend-production-cfeb7cca.up.railway.app/)
- **Source Code:** [https://github.com/SHIVAY1510/KRiKBUZZ](https://github.com/SHIVAY1510/KRiKBUZZ)

<p align="center"><img src="assets/divider.svg" alt="" width="100%" /></p>

## Features

<p align="center">
  <img src="assets/features.svg" alt="KRiKBUZZ LIVE Core Features" width="100%" />
</p>

- **Real Cricket Data:** Powered by **[SportScore](https://sportscore.com)** (primary, ~10,000 hits/day; attribution shown in UI) with optional **CricketData.org** fallback (`CRICAPI_KEY`), smart search (`matchSearch.js`), format filters (`T20`, `ODI`, `Test`), and IST (`Asia/Kolkata`) timestamps.
- **Full Multi-Innings Scorecards:** Parses SportScore's `match.scorecard.innings[]` for major/international matches (e.g., *South Africa vs England Test*: batting `R/B/4s/6s/SR`, bowling `O/M/R/W/Econ`, extras, totals). Smaller domestic leagues without player-level feeds show an honest unavailable notice rather than invented stats.
- **Always-Live `demo` Simulator:** Independent match (`id: demo`) running locally on SQLite (~2.5s interval) with authoritative single-source-of-truth scoring (`build_match_state()`), extras, run-outs, innings transitions, and 3-highlight innings summaries.
- **WebSocket Fan-Out & Reconnect Replay:** `/ws?matchId=<id>&since=<seq>` subscribes before reading SQLite, replays missed deliveries in order, deduplicates buffered events by `seq`, and streams live updates (`50` concurrent clients `< 1.0s` in `tests/test_websocket_load.py`).
- **Centralized API Manager:** Frontend `dedupGet()`, backend per-match `asyncio.Lock` deduplication, persistent SQLite caching (`cached_scorecards`), `Retry-After` cooldown persistence, stale-cache fallback during outages, and `0`-hit short-circuit for upcoming matches.
- **Predictions & 3D Podium Leaderboard:** Over-run predictions (`0-5`, `6-10`, `11+`, locked when over starts, `10` exact / `3` adjacent pts), real match winner picks, duplicate protection (`HTTP 409`), and pending-aware accuracy rankings.
- **Moderated Fan Chat:** Realtime chat with rate limit (`5 msgs / 10s → HTTP 429`) and rule + optional Groq LLM moderation (`HTTP 422`).
- **Grounded AI Match Centre:** Non-blocking commentary and `Ask the Match` Q&A backed strictly by stored SQLite data (deterministic fallback when no LLM key is set). Honest badge switches between `Grounded in Official Scorecard` and `Basic Match Data Only`.
- **3D UI, Auth & PWA:** Lazy-loaded Three.js / React Three Fiber stadium and AI orb with `WebGLGuard` 2D fallback, `prefers-reduced-motion`, Argon2 + JWT `HS256` RBAC, security headers, `.gitleaks.toml`, `.githooks/pre-commit`, and PWA manifest/service worker.

<p align="center"><img src="assets/divider.svg" alt="" width="100%" /></p>

## Screenshots

No fabricated screenshots are included. Add real captures into [`docs/screenshots/`](./docs/screenshots/README.md) (or `assets/`):

| View | Planned Path | What to Capture |
| --- | --- | --- |
| Home | `docs/screenshots/01-homepage-desktop.png` | 3D stadium hero, `LIVE DEMO` card, Live/Upcoming/Recent tabs |
| Live Match | `docs/screenshots/02-live-match-centre.png` | WebSocket scoreboard, commentary feed, run progression chart |
| Scorecard | `docs/screenshots/03-live-test-scorecard.png` | Full real batting & bowling tables (`/match/ss-england-vs-south-africa`) |
| AI Match Centre | `docs/screenshots/04-ai-match-centre.png` | `Ask the Match` with lazy-loaded 3D AI Orb |
| Predictions | `docs/screenshots/05-predictions.png` | Over-run (`0-5`, `6-10`, `11+`) & winner prediction cards |
| Leaderboard | `docs/screenshots/06-leaderboard.png` | 3D Gold/Silver/Bronze podium & standings table |

<!-- Uncomment after adding real screenshots:
![Home](docs/screenshots/01-homepage-desktop.png)
![Live Match](docs/screenshots/02-live-match-centre.png)
![Scorecard](docs/screenshots/03-live-test-scorecard.png)
![AI Match Centre](docs/screenshots/04-ai-match-centre.png)
![Predictions](docs/screenshots/05-predictions.png)
![Leaderboard](docs/screenshots/06-leaderboard.png)
-->

<p align="center"><img src="assets/divider.svg" alt="" width="100%" /></p>

## Tech Stack

| Layer | Stack (Verified from `package.json` & `requirements.txt`) |
| --- | --- |
| **Frontend** | React `18.3.1`, Vite `6.0.5`, React Router `7.1.1`, Tailwind CSS `4.0.0`, Framer Motion `15.0.3`, Recharts `2.15.0`, Lucide React `0.468.0`, Axios `1.7.9` |
| **3D Graphics** | Three.js `0.188.0`, React Three Fiber `8.18.0`, `@react-three/drei` `9.122.0` |
| **Backend** | FastAPI, Uvicorn (`uvicorn[standard]`), Pydantic Settings, SQLAlchemy, HTTPX, `email-validator`, `python-multipart` |
| **Auth & Security** | `pwdlib[argon2]` (Argon2 hashing), `python-jose[cryptography]` (JWT `HS256`) |
| **Database** | SQLite (WAL mode) locally / configurable `DATABASE_URL` via SQLAlchemy |
| **Realtime** | Native FastAPI WebSockets (`websockets`) with per-match `asyncio.Queue` |
| **AI (Optional)** | `groq` SDK (deterministic SQLite fallback when unset) |
| **Providers** | **SportScore** (primary) · **CricketData.org** (fallback) · ESPNcricinfo RSS (no-key fallback) |
| **Deployment** | Railway (`Dockerfile`), GitHub Pages (`.github/workflows/pages.yml`), Vercel (`frontend/vercel.json`), Render (`backend/Procfile`) |
| **Tests** | `pytest` (`24/24` passing — see [`TEST_REPORT.md`](./TEST_REPORT.md)) |

<p align="center"><img src="assets/divider.svg" alt="" width="100%" /></p>

## Architecture

<p align="center">
  <img src="assets/architecture.svg" alt="KRiKBUZZ LIVE Layered 3D Architecture" width="100%" />
</p>

```mermaid
sequenceDiagram
    participant C as Fan Client
    participant WS as FastAPI /ws Hub
    participant DB as SQLite Balls Table
    participant SIM as Ball Simulator

    C->>WS: Connect /ws?matchId=demo&since=42
    WS->>WS: Subscribe queue BEFORE DB read
    SIM-->>WS: Buffer live event (seq=45)
    WS->>DB: SELECT * FROM balls WHERE seq > 42 ORDER BY seq ASC
    DB-->>WS: Return [seq 43, seq 44]
    WS-->>C: Send seq 43, seq 44
    WS->>WS: Drain buffer (skip seq <= last_sent_seq)
    WS-->>C: Send seq 45
    SIM-->>WS: Live ball seq=46
    WS-->>C: Send seq 46 (< 1s for 50 clients in test)
```

<p align="center"><img src="assets/divider.svg" alt="" width="100%" /></p>

## Folder Structure

```text
KRiKBUZZ/
├── assets/                     # 3D isometric README SVGs (hero, features, architecture, divider)
├── docs/screenshots/README.md  # Real screenshot checklist
├── Dockerfile                  # Single-service container build (Railway)
├── .github/workflows/pages.yml # GitHub Pages frontend deploy workflow
├── .gitleaks.toml              # Secret scanning rules
├── .githooks/pre-commit        # Pre-commit secret guard
├── backend/
│   ├── main.py                 # FastAPI routes, WS hub, CORS, security headers, SPA fallback
│   ├── live_scores.py          # SportScore & CricketData.org manager, cache & cooldown
│   ├── simulator.py            # Demo ball simulator & authoritative build_match_state()
│   ├── websocket.py            # Per-match asyncio.Queue pub/sub manager
│   ├── ai.py                   # Async commentary, grounded Q&A & chat moderation
│   ├── auth.py                 # Argon2 hashing, JWT tokens & RBAC guards
│   ├── config.py               # pydantic-settings config + startup validation
│   ├── database.py             # SQLAlchemy engine & SQLite WAL setup
│   ├── models.py               # User, Match, Ball, Prediction, MatchPrediction, CachedScorecard, ChatMessage
│   ├── requirements.txt
│   ├── Procfile
│   └── .env.example
├── frontend/
│   ├── src/
│   │   ├── pages/              # Home, DemoMatchCentre, Match, SeriesPage, TeamsPage, PredictionsPage, LeaderboardPage, Login, Signup
│   │   ├── components/         # Scoreboard, Scorecard, BallFeed, Predictions, Leaderboard, FanChat, AskMatch, LiveTicker, Navbar, EventBanner, TeamBadge
│   │   ├── components/three/   # Lazy-loaded StadiumScene, AIOrbScene, WebGLGuard
│   │   ├── services/api.js     # Axios client with in-flight GET dedupGet()
│   │   └── utils/matchSearch.js# Team alias & relevance ranking search
│   ├── public/                 # manifest.json, sw.js, stadium-hero.jpg
│   ├── vite.config.js
│   ├── vercel.json
│   └── .env.example
└── tests/                      # 24 pytest tests (API, security, scoring, WS load, caching)
```

<p align="center"><img src="assets/divider.svg" alt="" width="100%" /></p>

## Setup Steps

### 1. Clone & Create Env Files

```bash
git clone https://github.com/SHIVAY1510/KRiKBUZZ.git
cd KRiKBUZZ
```

**Windows (PowerShell):**
```powershell
Copy-Item backend\.env.example backend\.env
Copy-Item frontend\.env.example frontend\.env.local
```

**macOS / Linux:**
```bash
cp backend/.env.example backend/.env
cp frontend/.env.example frontend/.env.local
```

### 2. Backend (DB auto-initializes on startup)

**Windows (PowerShell):**
```powershell
cd backend
python -m venv venv
.\venv\Scripts\python.exe -m pip install -r requirements.txt
.\venv\Scripts\python.exe -m uvicorn main:app --host 127.0.0.1 --port 8000
```

**macOS / Linux:**
```bash
cd backend
python3 -m venv venv
./venv/bin/pip install -r requirements.txt
./venv/bin/uvicorn main:app --host 127.0.0.1 --port 8000
```

- API: `http://127.0.0.1:8000` · Swagger Docs: `http://127.0.0.1:8000/docs`

### 3. Frontend

```bash
cd frontend
npm install
npm run dev -- --host 127.0.0.1 --port 5173
```

- App: `http://127.0.0.1:5173`

### 4. Tests & Production Build

```powershell
# Windows PowerShell
cd backend; .\venv\Scripts\python.exe -m pytest ..\tests -v
cd ..\frontend; npm run build
```

```bash
# macOS / Linux
cd backend && ./venv/bin/pytest ../tests -v
cd ../frontend && npm run build
```

<p align="center"><img src="assets/divider.svg" alt="" width="100%" /></p>

## Environment Variables (Names Only)

**Backend (`backend/.env` — never commit):**
- `APP_ENV` · `SECRET_KEY` *(required; ≥32 chars in production)* · `JWT_ALGORITHM` · `JWT_EXPIRE_MINUTES`
- `ADMIN_EMAIL` · `ADMIN_PASSWORD`
- `SPORTSCORE_API_KEY` *(primary cricket provider)* · `CRICAPI_KEY` *(optional fallback)*
- `GROQ_API_KEY` · `GEMINI_API_KEY` · `OPENROUTER_API_KEY` *(optional AI keys)*
- `DATABASE_URL` · `REDIS_URL` · `FRONTEND_URL` · `ENABLE_DEMO_SIMULATOR` · `SIMULATOR_INTERVAL_SECONDS`
- `ENCRYPTION_KEY` · `WEBHOOK_SECRET` · `SMTP_HOST` · `SMTP_PORT` · `SMTP_USER` · `SMTP_PASSWORD`

**Frontend (`frontend/.env.local` — never put secret API keys in `VITE_*`):**
- `VITE_API_URL` · `VITE_WS_URL`

<p align="center"><img src="assets/divider.svg" alt="" width="100%" /></p>

## API Reference

Verified against [`backend/main.py`](./backend/main.py).

| Method | Endpoint | Auth | Provider / Source | Purpose |
| --- | --- | --- | --- | --- |
| `GET` | `/api/health` | Public | Internal | `{ "status": "ok" }` |
| `POST` | `/api/auth/signup` | Public | SQLite | Register `fan` account (`201` / `409`) |
| `POST` | `/api/auth/login` | Public | SQLite | Authenticate (`200` / `401`) |
| `GET` | `/api/auth/me` | Bearer | SQLite | Current user profile |
| `GET` | `/api/matches` | Public | Internal / SQLite | List internal matches (incl. `demo`) |
| `GET` | `/api/matches/live` | Public | SportScore / CricketData.org | Real live matches |
| `GET` | `/api/matches/upcoming` | Public | SportScore / CricketData.org | Real upcoming fixtures |
| `GET` | `/api/matches/recent` | Public | SportScore / CricketData.org | Real completed results |
| `GET` | `/api/matches/refresh` | Public | SportScore / CricketData.org | Cooldown-protected manual refresh |
| `GET` | `/api/matches/{match_id}` | Public | Internal / SportScore / CricketData.org | Match summary/state |
| `GET` | `/api/matches/{match_id}/scorecard` | Public | Internal / SportScore / CricketData.org | Normalized multi-innings scorecard |
| `GET` | `/api/matches/{match_id}/balls?since=<seq>` | Public | SQLite (`demo`) | Deliveries after `seq` |
| `WS` | `/ws?matchId=<id>&since=<seq>` | Public | Internal WS Hub + SQLite | Live ball stream + replay |
| `POST` | `/api/matches/{match_id}/predictions` | Bearer | SQLite (`demo`) | Next-over bucket (`0-5`, `6-10`, `11+`) |
| `GET` | `/api/matches/{match_id}/predictions` | Bearer | SQLite | User predictions for a match |
| `POST` | `/api/matches/{match_id}/predict-winner` | Bearer | SQLite + Real Match Cache | Predict winner for real match |
| `GET` | `/api/predictions/me` | Bearer | SQLite | All user predictions |
| `GET` | `/api/leaderboard` | Public | SQLite | Global pending-aware rankings |
| `GET` | `/api/matches/{match_id}/leaderboard` | Public | SQLite | Match prediction rankings |
| `GET` | `/api/matches/{match_id}/chat` | Public | SQLite | Recent 50 chat messages |
| `POST` | `/api/matches/{match_id}/chat` | Bearer | SQLite + Groq (optional) | Chat (`422` moderation, `429` rate limit) |
| `POST` | `/api/matches/{match_id}/ask` | Public | SQLite + Groq (optional) | Grounded Q&A → `{ "answer": "..." }` |
| `POST` | `/api/matches/{match_id}/simulate` | **Admin** | Internal Simulator | Force one ball (`401` / `403` non-admin) |
| `GET` | `/api/live-scores` | Public | SportScore / CricketData.org | Unified live/upcoming/recent payload |
| `GET` | `/api/real-matches/{live,upcoming,recent,refresh}` | Public | SportScore / CricketData.org | Mirrored real-match endpoints |

<p align="center"><img src="assets/divider.svg" alt="" width="100%" /></p>

## Roadmap

- Route-level `React.lazy` splitting to reduce the main JS bundle below 500 kB (currently `963.11 kB`).
- Dedicated `/series/:slug` and `/teams/:slug` profile views.
- Pooled **PostgreSQL** + **Redis Pub/Sub** multi-instance WebSocket scaling *(current tested capacity: 50 concurrent WS clients `< 1.0s`; 100k concurrent fans is a scaling target, not yet load-tested)*.
- Browser push notifications for wickets and an explicit open-source `LICENSE` file.

---

## Contributing

1. Fork the repository and create a feature branch (`git checkout -b feat/your-feature`).
2. Never commit `.env`, `.env.local`, `*.db`, or API keys.
3. Verify `pytest ../tests -v` and `npm run build` pass before opening a pull request.

---

## Author

**Shivay**
- GitHub: [@SHIVAY1510](https://github.com/SHIVAY1510)
- LinkedIn: [linkedin.com/in/shivay0110](https://www.linkedin.com/in/shivay0110)

---

### Supporting Audit & Engineering Reports
[PROJECT_AUDIT.md](./PROJECT_AUDIT.md) · [UI_UX_IMPROVEMENTS.md](./UI_UX_IMPROVEMENTS.md) · [BUG_REPORT.md](./BUG_REPORT.md) · [FIXES_COMPLETED.md](./FIXES_COMPLETED.md) · [SCORECARD_FIX_REPORT.md](./SCORECARD_FIX_REPORT.md) · [CRICKET_API_OPTIMIZATION_REPORT.md](./CRICKET_API_OPTIMIZATION_REPORT.md) · [PERFORMANCE_REPORT.md](./PERFORMANCE_REPORT.md) · [SECURITY_AUDIT.md](./SECURITY_AUDIT.md) · [TEST_REPORT.md](./TEST_REPORT.md) · [DEPLOYMENT_GUIDE.md](./DEPLOYMENT_GUIDE.md) · [README_CHANGELOG.md](./README_CHANGELOG.md) -->
<p align="center">
  <img src="assets/hero.svg" alt="KRiKBUZZ LIVE — Real-Time 3D Cricket Match Centre" width="100%" />
</p>

<p align="center">
  <strong>Real-time cricket scores, sub-second WebSocket replay, multi-innings scorecards, 3D stadium visuals, predictions, moderated fan chat, and grounded AI match Q&amp;A.</strong>
</p>

<p align="center">
  <a href="https://frontend-production-cfeb7cca.up.railway.app/"><img src="https://img.shields.io/badge/Live_Demo-Railway-0B0D0E?style=for-the-badge&logo=railway&logoColor=white" alt="Live Demo" /></a>
  <a href="https://github.com/SHIVAY1510/KRiKBUZZ"><img src="https://img.shields.io/badge/GitHub-SHIVAY1510%2FKRiKBUZZ-181717?style=for-the-badge&logo=github&logoColor=white" alt="GitHub" /></a>
  <img src="https://img.shields.io/badge/FastAPI-009688?style=for-the-badge&logo=fastapi&logoColor=white" alt="FastAPI" />
  <img src="https://img.shields.io/badge/React_18-20232A?style=for-the-badge&logo=react&logoColor=61DAFB" alt="React 18" />
  <img src="https://img.shields.io/badge/Three.js-000000?style=for-the-badge&logo=threedotjs&logoColor=white" alt="Three.js" />
  <img src="https://img.shields.io/badge/Tailwind_CSS_4-38B2AC?style=for-the-badge&logo=tailwind-css&logoColor=white" alt="Tailwind CSS 4" />
  <a href="./TEST_REPORT.md"><img src="https://img.shields.io/badge/pytest-24%2F24%20passing-19D879?style=for-the-badge" alt="pytest 24/24 passing" /></a>
</p>

## Live Demo

- **Web App (Railway):** [https://frontend-production-cfeb7cca.up.railway.app/](https://frontend-production-cfeb7cca.up.railway.app/)
- **Source Code:** [https://github.com/SHIVAY1510/KRiKBUZZ](https://github.com/SHIVAY1510/KRiKBUZZ)

<p align="center"><img src="assets/divider.svg" alt="" width="100%" /></p>

## Features

<p align="center">
  <img src="assets/features.svg" alt="KRiKBUZZ LIVE Core Features" width="100%" />
</p>

- **Real Cricket Data:** Powered by **[SportScore](https://sportscore.com)** (primary, ~10,000 hits/day; attribution shown in UI) with optional **CricketData.org** fallback (`CRICAPI_KEY`), smart search (`matchSearch.js`), format filters (`T20`, `ODI`, `Test`), and IST (`Asia/Kolkata`) timestamps.
- **Full Multi-Innings Scorecards:** Parses SportScore's `match.scorecard.innings[]` for major/international matches (e.g., *South Africa vs England Test*: batting `R/B/4s/6s/SR`, bowling `O/M/R/W/Econ`, extras, totals). Smaller domestic leagues without player-level feeds show an honest unavailable notice rather than invented stats.
- **Always-Live `demo` Simulator:** Independent match (`id: demo`) running locally on SQLite (~2.5s interval) with authoritative single-source-of-truth scoring (`build_match_state()`), extras, run-outs, innings transitions, and 3-highlight innings summaries.
- **WebSocket Fan-Out & Reconnect Replay:** `/ws?matchId=<id>&since=<seq>` subscribes before reading SQLite, replays missed deliveries in order, deduplicates buffered events by `seq`, and streams live updates (`50` concurrent clients `< 1.0s` in `tests/test_websocket_load.py`).
- **Centralized API Manager:** Frontend `dedupGet()`, backend per-match `asyncio.Lock` deduplication, persistent SQLite caching (`cached_scorecards`), `Retry-After` cooldown persistence, stale-cache fallback during outages, and `0`-hit short-circuit for upcoming matches.
- **Predictions & 3D Podium Leaderboard:** Over-run predictions (`0-5`, `6-10`, `11+`, locked when over starts, `10` exact / `3` adjacent pts), real match winner picks, duplicate protection (`HTTP 409`), and pending-aware accuracy rankings.
- **Moderated Fan Chat:** Realtime chat with rate limit (`5 msgs / 10s → HTTP 429`) and rule + optional Groq LLM moderation (`HTTP 422`).
- **Grounded AI Match Centre:** Non-blocking commentary and `Ask the Match` Q&A backed strictly by stored SQLite data (deterministic fallback when no LLM key is set). Honest badge switches between `Grounded in Official Scorecard` and `Basic Match Data Only`.
- **3D UI, Auth & PWA:** Lazy-loaded Three.js / React Three Fiber stadium and AI orb with `WebGLGuard` 2D fallback, `prefers-reduced-motion`, Argon2 + JWT `HS256` RBAC, security headers, `.gitleaks.toml`, `.githooks/pre-commit`, and PWA manifest/service worker.

<p align="center"><img src="assets/divider.svg" alt="" width="100%" /></p>

## Screenshots

![Live demo match centre with scoreboard, run progression and ball-by-ball commentary](docs/screenshots/02-live-match-centre.png)

More views still to capture, into [`docs/screenshots/`](./docs/screenshots/README.md):

| View | Planned Path | What to Capture |
| --- | --- | --- |
| Home | `docs/screenshots/01-homepage-desktop.png` | 3D stadium hero, `LIVE DEMO` card, Live/Upcoming/Recent tabs |
| Scorecard | `docs/screenshots/03-live-test-scorecard.png` | Full real batting & bowling tables (`/match/ss-england-vs-south-africa`) |
| AI Match Centre | `docs/screenshots/04-ai-match-centre.png` | `Ask the Match` with lazy-loaded 3D AI Orb |
| Predictions | `docs/screenshots/05-predictions.png` | Over-run (`0-5`, `6-10`, `11+`) & winner prediction cards |
| Leaderboard | `docs/screenshots/06-leaderboard.png` | 3D Gold/Silver/Bronze podium & standings table |

<!-- Uncomment after adding real screenshots:
![Home](docs/screenshots/01-homepage-desktop.png)
![Scorecard](docs/screenshots/03-live-test-scorecard.png)
![AI Match Centre](docs/screenshots/04-ai-match-centre.png)
![Predictions](docs/screenshots/05-predictions.png)
![Leaderboard](docs/screenshots/06-leaderboard.png)
-->

<p align="center"><img src="assets/divider.svg" alt="" width="100%" /></p>

## Tech Stack

| Layer | Stack (Verified from `package.json` & `requirements.txt`) |
| --- | --- |
| **Frontend** | React `18.3.1`, Vite `6.0.5`, React Router `7.1.1`, Tailwind CSS `4.0.0`, Framer Motion `15.0.3`, Recharts `2.15.0`, Lucide React `0.468.0`, Axios `1.7.9` |
| **3D Graphics** | Three.js `0.188.0`, React Three Fiber `8.18.0`, `@react-three/drei` `9.122.0` |
| **Backend** | FastAPI, Uvicorn (`uvicorn[standard]`), Pydantic Settings, SQLAlchemy, HTTPX, `email-validator`, `python-multipart` |
| **Auth & Security** | `pwdlib[argon2]` (Argon2 hashing), `python-jose[cryptography]` (JWT `HS256`) |
| **Database** | SQLite (WAL mode) locally / configurable `DATABASE_URL` via SQLAlchemy |
| **Realtime** | Native FastAPI WebSockets (`websockets`) with per-match `asyncio.Queue` |
| **AI (Optional)** | `groq` SDK (deterministic SQLite fallback when unset) |
| **Providers** | **SportScore** (primary) · **CricketData.org** (fallback) · ESPNcricinfo RSS (no-key fallback) |
| **Deployment** | Railway (`Dockerfile`), GitHub Pages (`.github/workflows/pages.yml`), Vercel (`frontend/vercel.json`), Render (`backend/Procfile`) |
| **Tests** | `pytest` (`24/24` passing — see [`TEST_REPORT.md`](./TEST_REPORT.md)) |

<p align="center"><img src="assets/divider.svg" alt="" width="100%" /></p>

## Architecture

<p align="center">
  <img src="assets/architecture.svg" alt="KRiKBUZZ LIVE Layered 3D Architecture" width="100%" />
</p>

```mermaid
sequenceDiagram
    participant C as Fan Client
    participant WS as FastAPI /ws Hub
    participant DB as SQLite Balls Table
    participant SIM as Ball Simulator

    C->>WS: Connect /ws?matchId=demo&since=42
    WS->>WS: Subscribe queue BEFORE DB read
    SIM-->>WS: Buffer live event (seq=45)
    WS->>DB: SELECT * FROM balls WHERE seq > 42 ORDER BY seq ASC
    DB-->>WS: Return [seq 43, seq 44]
    WS-->>C: Send seq 43, seq 44
    WS->>WS: Drain buffer (skip seq <= last_sent_seq)
    WS-->>C: Send seq 45
    SIM-->>WS: Live ball seq=46
    WS-->>C: Send seq 46 (< 1s for 50 clients in test)
```

<p align="center"><img src="assets/divider.svg" alt="" width="100%" /></p>

## Folder Structure

```text
KRiKBUZZ/
├── assets/                     # 3D isometric README SVGs (hero, features, architecture, divider)
├── docs/screenshots/README.md  # Real screenshot checklist
├── Dockerfile                  # Single-service container build (Railway)
├── .github/workflows/pages.yml # GitHub Pages frontend deploy workflow
├── .gitleaks.toml              # Secret scanning rules
├── .githooks/pre-commit        # Pre-commit secret guard
├── backend/
│   ├── main.py                 # FastAPI routes, WS hub, CORS, security headers, SPA fallback
│   ├── live_scores.py          # SportScore & CricketData.org manager, cache & cooldown
│   ├── simulator.py            # Demo ball simulator & authoritative build_match_state()
│   ├── websocket.py            # Per-match asyncio.Queue pub/sub manager
│   ├── ai.py                   # Async commentary, grounded Q&A & chat moderation
│   ├── auth.py                 # Argon2 hashing, JWT tokens & RBAC guards
│   ├── config.py               # pydantic-settings config + startup validation
│   ├── database.py             # SQLAlchemy engine & SQLite WAL setup
│   ├── models.py               # User, Match, Ball, Prediction, MatchPrediction, CachedScorecard, ChatMessage
│   ├── requirements.txt
│   ├── Procfile
│   └── .env.example
├── frontend/
│   ├── src/
│   │   ├── pages/              # Home, DemoMatchCentre, Match, SeriesPage, TeamsPage, PredictionsPage, LeaderboardPage, Login, Signup
│   │   ├── components/         # Scoreboard, Scorecard, BallFeed, Predictions, Leaderboard, FanChat, AskMatch, LiveTicker, Navbar, EventBanner, TeamBadge
│   │   ├── components/three/   # Lazy-loaded StadiumScene, AIOrbScene, WebGLGuard
│   │   ├── services/api.js     # Axios client with in-flight GET dedupGet()
│   │   └── utils/matchSearch.js# Team alias & relevance ranking search
│   ├── public/                 # manifest.json, sw.js, stadium-hero.jpg
│   ├── vite.config.js
│   ├── vercel.json
│   └── .env.example
└── tests/                      # 24 pytest tests (API, security, scoring, WS load, caching)
```

<p align="center"><img src="assets/divider.svg" alt="" width="100%" /></p>

## Setup Steps

### 1. Clone & Create Env Files

```bash
git clone https://github.com/SHIVAY1510/KRiKBUZZ.git
cd KRiKBUZZ
```

**Windows (PowerShell):**
```powershell
Copy-Item backend\.env.example backend\.env
Copy-Item frontend\.env.example frontend\.env.local
```

**macOS / Linux:**
```bash
cp backend/.env.example backend/.env
cp frontend/.env.example frontend/.env.local
```

**Required:** open `backend/.env` and replace the `SECRET_KEY` placeholder, or the backend will not start. Generate a value with:

```bash
python -c "import secrets; print(secrets.token_hex(32))"   # use python3 on macOS / Linux
```

For the live `demo` match, also set `ENABLE_DEMO_SIMULATOR=true` in the same file (`.env.example` ships it as `false`).

### 2. Backend (DB auto-initializes on startup)

**Windows (PowerShell):**
```powershell
cd backend
python -m venv venv
.\venv\Scripts\python.exe -m pip install -r requirements.txt
.\venv\Scripts\python.exe -m uvicorn main:app --host 127.0.0.1 --port 8000
```

**macOS / Linux:**
```bash
cd backend
python3 -m venv venv
./venv/bin/pip install -r requirements.txt
./venv/bin/uvicorn main:app --host 127.0.0.1 --port 8000
```

- API: `http://127.0.0.1:8000` · Swagger Docs: `http://127.0.0.1:8000/docs`

### 3. Frontend

```bash
cd frontend
npm install
npm run dev -- --host 127.0.0.1 --port 5173
```

- App: `http://127.0.0.1:5173`

### 4. Tests & Production Build

```powershell
# Windows PowerShell
cd backend; .\venv\Scripts\python.exe -m pytest ..\tests -v
cd ..\frontend; npm run build
```

```bash
# macOS / Linux
cd backend && ./venv/bin/pytest ../tests -v
cd ../frontend && npm run build
```

<p align="center"><img src="assets/divider.svg" alt="" width="100%" /></p>

## Environment Variables (Names Only)

**Backend (`backend/.env` — never commit):**
- `APP_ENV` · `SECRET_KEY` *(required; ≥32 chars in production)* · `JWT_ALGORITHM` · `JWT_EXPIRE_MINUTES`
- `ADMIN_EMAIL` · `ADMIN_PASSWORD`
- `SPORTSCORE_API_KEY` *(primary cricket provider)* · `CRICAPI_KEY` *(optional fallback)*
- `GROQ_API_KEY` · `GEMINI_API_KEY` · `OPENROUTER_API_KEY` *(optional AI keys)*
- `DATABASE_URL` · `REDIS_URL` · `FRONTEND_URL` · `ENABLE_DEMO_SIMULATOR` · `SIMULATOR_INTERVAL_SECONDS`
- `ENCRYPTION_KEY` · `WEBHOOK_SECRET` · `SMTP_HOST` · `SMTP_PORT` · `SMTP_USER` · `SMTP_PASSWORD`

**Frontend (`frontend/.env.local` — never put secret API keys in `VITE_*`):**
- `VITE_API_URL` · `VITE_WS_URL`

<p align="center"><img src="assets/divider.svg" alt="" width="100%" /></p>

## API Reference

Verified against [`backend/main.py`](./backend/main.py).

| Method | Endpoint | Auth | Provider / Source | Purpose |
| --- | --- | --- | --- | --- |
| `GET` | `/api/health` | Public | Internal | `{ "status": "ok" }` |
| `POST` | `/api/auth/signup` | Public | SQLite | Register `fan` account (`201` / `409`) |
| `POST` | `/api/auth/login` | Public | SQLite | Authenticate (`200` / `401`) |
| `GET` | `/api/auth/me` | Bearer | SQLite | Current user profile |
| `GET` | `/api/matches` | Public | Internal / SQLite | List internal matches (incl. `demo`) |
| `GET` | `/api/matches/live` | Public | SportScore / CricketData.org | Real live matches |
| `GET` | `/api/matches/upcoming` | Public | SportScore / CricketData.org | Real upcoming fixtures |
| `GET` | `/api/matches/recent` | Public | SportScore / CricketData.org | Real completed results |
| `GET` | `/api/matches/refresh` | Public | SportScore / CricketData.org | Cooldown-protected manual refresh |
| `GET` | `/api/matches/{match_id}` | Public | Internal / SportScore / CricketData.org | Match summary/state |
| `GET` | `/api/matches/{match_id}/scorecard` | Public | Internal / SportScore / CricketData.org | Normalized multi-innings scorecard |
| `GET` | `/api/matches/{match_id}/balls?since=<seq>` | Public | SQLite (`demo`) | Deliveries after `seq` |
| `WS` | `/ws?matchId=<id>&since=<seq>` | Public | Internal WS Hub + SQLite | Live ball stream + replay |
| `POST` | `/api/matches/{match_id}/predictions` | Bearer | SQLite (`demo`) | Next-over bucket (`0-5`, `6-10`, `11+`) |
| `GET` | `/api/matches/{match_id}/predictions` | Bearer | SQLite | User predictions for a match |
| `POST` | `/api/matches/{match_id}/predict-winner` | Bearer | SQLite + Real Match Cache | Predict winner for real match |
| `GET` | `/api/predictions/me` | Bearer | SQLite | All user predictions |
| `GET` | `/api/leaderboard` | Public | SQLite | Global pending-aware rankings |
| `GET` | `/api/matches/{match_id}/leaderboard` | Public | SQLite | Match prediction rankings |
| `GET` | `/api/matches/{match_id}/chat` | Public | SQLite | Recent 50 chat messages |
| `POST` | `/api/matches/{match_id}/chat` | Bearer | SQLite + Groq (optional) | Chat (`422` moderation, `429` rate limit) |
| `POST` | `/api/matches/{match_id}/ask` | Public | SQLite + Groq (optional) | Grounded Q&A → `{ "answer": "..." }` |
| `POST` | `/api/matches/{match_id}/simulate` | **Admin** | Internal Simulator | Force one ball (`401` / `403` non-admin) |
| `GET` | `/api/live-scores` | Public | SportScore / CricketData.org | Unified live/upcoming/recent payload |
| `GET` | `/api/real-matches/{live,upcoming,recent,refresh}` | Public | SportScore / CricketData.org | Mirrored real-match endpoints |

<p align="center"><img src="assets/divider.svg" alt="" width="100%" /></p>

## Roadmap

- Route-level `React.lazy` splitting to reduce the main JS bundle below 500 kB (currently `963.11 kB`).
- Dedicated `/series/:slug` and `/teams/:slug` profile views.
- Pooled **PostgreSQL** + **Redis Pub/Sub** multi-instance WebSocket scaling *(current tested capacity: 50 concurrent WS clients `< 1.0s`; 100k concurrent fans is a scaling target, not yet load-tested)*.
- Browser push notifications for wickets and an explicit open-source `LICENSE` file.

---

## Contributing

1. Fork the repository and create a feature branch (`git checkout -b feat/your-feature`).
2. Never commit `.env`, `.env.local`, `*.db`, or API keys.
3. Verify `pytest ../tests -v` and `npm run build` pass before opening a pull request.

---

## Author

**Shivay**
- GitHub: [@SHIVAY1510](https://github.com/SHIVAY1510)
- LinkedIn: [linkedin.com/in/shivay0110](https://www.linkedin.com/in/shivay0110)

---

### Supporting Audit & Engineering Reports
[PROJECT_AUDIT.md](./PROJECT_AUDIT.md) · [UI_UX_IMPROVEMENTS.md](./UI_UX_IMPROVEMENTS.md) · [BUG_REPORT.md](./BUG_REPORT.md) · [FIXES_COMPLETED.md](./FIXES_COMPLETED.md) · [SCORECARD_FIX_REPORT.md](./SCORECARD_FIX_REPORT.md) · [CRICKET_API_OPTIMIZATION_REPORT.md](./CRICKET_API_OPTIMIZATION_REPORT.md) · [PERFORMANCE_REPORT.md](./PERFORMANCE_REPORT.md) · [SECURITY_AUDIT.md](./SECURITY_AUDIT.md) · [TEST_REPORT.md](./TEST_REPORT.md) · [DEPLOYMENT_GUIDE.md](./DEPLOYMENT_GUIDE.md) · [README_CHANGELOG.md](./README_CHANGELOG.md)
