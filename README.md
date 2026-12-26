<div align="center">

# KRiKBUZZ LIVE

**Real-Time 3D Cricket Match Centre & Broadcast Platform**

[![FastAPI](https://img.shields.io/badge/FastAPI-009688?style=for-the-badge&logo=fastapi&logoColor=white)](https://fastapi.tiangolo.com/)
[![React](https://img.shields.io/badge/React-20232A?style=for-the-badge&logo=react&logoColor=61DAFB)](https://react.dev/)
[![Vite](https://img.shields.io/badge/Vite-646CFF?style=for-the-badge&logo=vite&logoColor=white)](https://vitejs.dev/)
[![Three.js](https://img.shields.io/badge/Three.js-000000?style=for-the-badge&logo=threedotjs&logoColor=white)](https://threejs.org/)
[![Tailwind CSS](https://img.shields.io/badge/Tailwind_CSS-38B2AC?style=for-the-badge&logo=tailwind-css&logoColor=white)](https://tailwindcss.com/)
[![WebSockets](https://img.shields.io/badge/WebSockets-Realtime-19D879?style=for-the-badge)](https://developer.mozilla.org/en-US/docs/Web/API/WebSockets_API)
[![Tests](https://img.shields.io/badge/pytest-24%2F24%20passing-19D879?style=for-the-badge)](./TEST_REPORT.md)
[![Live Demo](https://img.shields.io/badge/Live_Demo-Railway-0B0D0E?style=for-the-badge&logo=railway&logoColor=white)](https://frontend-production-cfeb7cca.up.railway.app/)

**[Open Live App →](https://frontend-production-cfeb7cca.up.railway.app/)**

Live scores, sub-second WebSocket ball-by-ball updates, missed-ball reconnect replay, multi-innings scorecards, interactive 3D stadium & AI orb, next-over predictions with a 3D podium leaderboard, moderated fan chat, and grounded AI Match Q&A.

</div>

---

## Highlights

- **Real Cricket Data (SportScore + CricketData.org fallback)** — Live, Upcoming, and Recent matches powered by **[SportScore](https://sportscore.com)** (~10,000 hits/day) with CricketData.org fallback, smart search, format filters (`T20` / `ODI` / `Test`), IST (`Asia/Kolkata`) timestamps, and multi-innings scorecards (`R, B, 4s, 6s, SR` and `O, M, R, W, Wd, NB, Econ`).
- **Centralized API Manager** — Single-flight per-match request deduplication, persistent SQLite caching (24h completed scorecards, 15m live/lists), `Retry-After` handling, restart-persistent cooldown circuit breaker, and 0-hit short-circuit for upcoming matches.
- **Always-Live `demo` Match Simulator** — Independent real-time match (`id: demo`) bowling every ~3 seconds with authoritative single-source-of-truth scoring (`build_match_state`), extras (wides, no-balls, byes, leg-byes), wickets, innings transitions, and 3-highlight AI innings summaries.
- **Resilient Real-Time WebSockets** — Sub-second fan-out with monotonically increasing `seq` numbers, **subscribe-before-replay** reconnect catch-up, and `seq` deduplication so fans never miss or duplicate a delivery.
- **Cinematic 3D Experience** — Lazy-loaded React Three Fiber nighttime stadium, hover-interactive rotating crimson cricket ball, glowing AI Orb, 3D Gold/Silver/Bronze podium leaderboard, `WebGLGuard` 2D fallback, and `prefers-reduced-motion` support.
- **Predictions & Leaderboard** — Over-run predictions (`0–5`, `6–10`, `11+`, locked when the over starts, `10` exact / `3` adjacent points), match winner predictions, and pending-aware accuracy rankings.
- **Moderated Fan Chat** — Real-time WebSocket chat with server-side rate limiting (`5 messages / 10s → HTTP 429`) and rule + AI abuse moderation (`HTTP 422`).
- **Grounded AI Match Centre** — Non-blocking ball commentary and "Ask the Match" Q&A grounded strictly in stored SQLite match/scorecard data (never invents stats), with deterministic fallback and Voice Ask support.
- **Security Hardened** — Argon2 password hashing, JWT auth with expiration, server-side `fan`/`admin` RBAC, security headers, backend-only secrets, `.gitignore`, `.gitleaks.toml`, and `.githooks/pre-commit`.
- **PWA Ready** — Web app manifest and service worker for offline scorecard shell support.

---

## System Architecture

```mermaid
flowchart LR
    U["Browser / Mobile Fan Client<br/>React + Vite + R3F + Framer Motion"]
    API["FastAPI Backend<br/>REST API + Auth + Security Headers"]
    WS["WebSocket Hub<br/>/ws?matchId=...&since=seq"]
    SIM["Demo Ball Simulator<br/>Every ~3s (Independent)"]
    MGR["Centralized Cricket API Manager<br/>Dedup + Cooldown + Retry-After"]
    DB[("SQLite (WAL Mode)<br/>Users, Balls, Predictions,<br/>Chat, CachedScorecards")]
    CRIC["SportScore API (Primary)<br/>+ CricketData.org Fallback"]
    AI["Groq LLM (Optional)<br/>+ Deterministic Fallback"]

    U <-->|"REST (HTTPS / JSON)"| API
    U <-->|"Realtime (WS / WSS)"| WS
    API --> DB
    API --> MGR
    MGR <-->|"Cache Read / Write"| DB
    MGR -->|"Quota-Protected Fetch"| CRIC
    SIM -->|"Persist Delivery"| DB
    SIM -->|"Broadcast seq"| WS
    SIM -.->|"Non-blocking"| AI
    API -->|"Q&A / Moderation"| AI
    WS -.->|"Missed-ball Replay"| DB
```

---

## Core Workflows

### 1. Real-Time WebSocket & Reconnect Replay Workflow

To eliminate replay/live race conditions, the server **subscribes the client before querying the database**, replays missed deliveries in order, drains buffered live events with `seq` deduplication, and then streams live updates.

```mermaid
sequenceDiagram
    participant C as Fan Client
    participant WS as FastAPI /ws Hub
    participant DB as SQLite Balls Table
    participant SIM as Ball Simulator

    C->>WS: Connect /ws?matchId=demo&since=42
    WS->>WS: Subscribe queue BEFORE DB read
    Note over SIM,WS: New ball seq=45 may arrive during replay
    SIM-->>WS: Buffer live event (seq=45) in queue
    WS->>DB: SELECT * FROM balls WHERE seq > 42 ORDER BY seq ASC
    DB-->>WS: Return [seq 43, seq 44]
    WS-->>C: Send seq 43, seq 44
    WS->>WS: Drain buffer (skip seq <= last_sent_seq)
    WS-->>C: Send seq 45
    SIM-->>WS: Live ball seq=46
    WS-->>C: Send seq 46 (< 1s fan-out)
```

### 2. CricketData.org Caching, Deduplication & Cooldown Workflow

Protects the free-tier **100 hits/day** quota across server restarts and concurrent users while preserving previously fetched scorecards during outages.

```mermaid
flowchart TD
    REQ["Client requests /api/matches/{id}/scorecard"] --> FDEDUP["Frontend dedupGet()<br/>(shares in-flight promise)"]
    FDEDUP --> CACHE{"Fresh in Memory<br/>or SQLite Cache?"}
    CACHE -->|"Yes (24h completed / 15m live)"| RET_OK["Return Cached Scorecard<br/>(0 external hits)"]
    CACHE -->|"No"| UPCOMING{"Match category<br/>== upcoming?"}
    UPCOMING -->|"Yes"| RET_NS["Return scorecard_status: not_started<br/>(0 external hits)"]
    UPCOMING -->|"No"| LOCK["Per-match asyncio.Lock<br/>(single-flight dedup)"]
    LOCK --> CD{"Persisted Cooldown<br/>Active in SQLite?"}
    CD -->|"Yes"| STALE["Return Stale Cache if available<br/>else rate_limited + cooldown timer"]
    CD -->|"No"| CALL["GET api.cricapi.com/v1/match_scorecard"]
    CALL --> RESP{"HTTP 429 or<br/>Blocked/Quota Reason?"}
    RESP -->|"Yes"| SET_CD["Parse Retry-After & Persist<br/>Cooldown in SQLite"] --> STALE
    RESP -->|"200 Success"| NORM["Normalize Bat / Bowl / Extras / Totals<br/>Save to SQLite + Memory"] --> RET_FRESH["Return Fresh Scorecard"]
```

### 3. Predictions Locking, Scoring & Leaderboard Workflow

```mermaid
flowchart LR
    P1["Fan submits prediction<br/>POST /predictions {innings, over, bucket}"]
    P2{"Over already<br/>started?"}
    P3["HTTP 400: Locked"]
    P4{"Duplicate for<br/>user+innings+over?"}
    P5["HTTP 409: Conflict"]
    P6["Persist Prediction<br/>(is_scored = false)"]
    P7["Legal ball completes over<br/>in simulator.py"]
    P8["Score pending predictions:<br/>Exact = 10 pts | Adjacent = 3 pts | Else = 0"]
    P9["Broadcast over_complete<br/>& update Leaderboard"]

    P1 --> P2
    P2 -->|"Yes"| P3
    P2 -->|"No"| P4
    P4 -->|"Yes"| P5
    P4 -->|"No"| P6
    P6 -.-> P7
    P7 --> P8 --> P9
```

---

## API Contract

| Method | Endpoint | Auth | Purpose |
| --- | --- | --- | --- |
| `GET` | `/api/health` | Public | Health check → `{ "status": "ok" }` |
| `POST` | `/api/auth/signup` | Public | Create `fan` account → `{ token, user }` |
| `POST` | `/api/auth/login` | Public | Authenticate → `{ token, user }` |
| `GET` | `/api/auth/me` | Bearer | Current user profile |
| `GET` | `/api/matches` | Public | List internal live matches (incl. `demo`) |
| `GET` | `/api/matches/live` | Public | Real live CricketData.org matches |
| `GET` | `/api/matches/upcoming` | Public | Real upcoming fixtures |
| `GET` | `/api/matches/recent` | Public | Real completed results |
| `GET` | `/api/matches/refresh` | Public | Cooldown-protected manual refresh |
| `GET` | `/api/matches/{id}/scorecard` | Public | Normalized multi-innings scorecard |
| `GET` | `/api/matches/{id}/balls?since=<seq>` | Public | Stored deliveries after `seq` |
| `WS` | `/ws?matchId=<id>&since=<seq>` | Public | Live ball feed + reconnect replay |
| `POST` | `/api/matches/{id}/predictions` | Bearer | Submit next-over bucket (`0-5`, `6-10`, `11+`) |
| `POST` | `/api/matches/{id}/predict-winner` | Bearer | Predict real match winner |
| `GET` | `/api/matches/{id}/leaderboard` | Public | Match prediction rankings |
| `GET` | `/api/leaderboard` | Public | Global pending-aware rankings |
| `POST` | `/api/matches/{id}/chat` | Bearer | Moderated chat (`422` abuse, `429` rate limit) |
| `POST` | `/api/matches/{id}/ask` | Public | Grounded Q&A → `{ "answer": "..." }` |
| `POST` | `/api/matches/{id}/simulate` | **Admin** | Force one delivery (`401`/`403` for non-admin) |

---

## Project Structure

```text
krikbuzz-live/
├── backend/
│   ├── main.py              # FastAPI routes, WS endpoint, security middleware
│   ├── live_scores.py       # Centralized CricketData.org manager, cache & cooldown
│   ├── simulator.py         # Demo ball simulator & authoritative build_match_state
│   ├── websocket.py         # Per-match asyncio.Queue pub/sub hub
│   ├── ai.py                # Grounded commentary, Q&A & chat moderation
│   ├── auth.py              # Argon2 hashing, JWT tokens & RBAC guards
│   ├── config.py            # Centralized pydantic-settings validation
│   ├── database.py          # SQLAlchemy + SQLite WAL setup
│   ├── models.py            # User, Match, Ball, Prediction, CachedScorecard, Chat
│   └── .env.example         # Placeholder environment template
├── frontend/
│   ├── src/
│   │   ├── pages/           # Home, DemoMatchCentre, Match (5 tabs), Predictions, Leaderboard, Series, Teams, Auth
│   │   ├── components/      # Scoreboard, Scorecard, BallFeed, Predictions, Leaderboard, FanChat, AskMatch
│   │   ├── components/three/# Lazy-loaded StadiumScene, AIOrbScene, WebGLGuard
│   │   ├── services/api.js  # Axios client with in-flight GET deduplication
│   │   └── utils/           # Smart team/alias/tournament match search
│   ├── public/              # PWA manifest.json, sw.js & hero backdrop
│   └── .env.example         # Public API/WS URL template (no secrets)
├── tests/                   # 24 pytest contract, scoring, WS load & cache tests
├── .gitleaks.toml           # Secret scanning configuration
└── .githooks/pre-commit     # Pre-commit secret guard
```

---

## Quickstart

### 1. Configure Environment Variables

Copy the example templates and fill in your own local values (never commit `.env` or `.env.local`):

```powershell
# Backend (backend/.env)
Copy-Item backend\.env.example backend\.env

# Frontend (frontend/.env.local)
Copy-Item frontend\.env.example frontend\.env.local
```

```env
# backend/.env
APP_ENV=development
SECRET_KEY=<64-char-random-hex>
SPORTSCORE_API_KEY=<your_sportscore_api_key>
CRICAPI_KEY=<optional_cricketdata_org_fallback_key>
GROQ_API_KEY=<optional_groq_key>
ADMIN_EMAIL=<admin_email>
ADMIN_PASSWORD=<strong_password>
ENABLE_DEMO_SIMULATOR=true
DATABASE_URL=sqlite:///./krikbuzz.db
FRONTEND_URL=http://localhost:5173
```

```env
# frontend/.env.local (never put secret API keys in VITE_* vars)
VITE_API_URL=http://localhost:8000
VITE_WS_URL=ws://localhost:8000
```

### 2. Run Backend

```powershell
cd backend
.\venv\Scripts\python.exe -m uvicorn main:app --host 127.0.0.1 --port 8000
```

- API: `http://127.0.0.1:8000`
- Interactive Swagger Docs: `http://127.0.0.1:8000/docs`

### 3. Run Frontend

```powershell
cd frontend
npm install
npm run dev -- --host 127.0.0.1 --port 5173
```

- App: `http://127.0.0.1:5173`

### 4. Run Tests & Production Build

```powershell
# Backend & contract tests (24 tests: scoring, WS 50-client load, dedup, cooldown, security)
cd backend
.\venv\Scripts\python.exe -m pytest ..\tests -v

# Frontend production build
cd ..\frontend
npm run build
```

---

## Scaling to 100,000 Concurrent Fans

1. **What breaks first:** SQLite single-writer contention and the single-process in-memory WebSocket hub.
2. **Production upgrade path:**
   - Replace SQLite with pooled **PostgreSQL** for deliveries, predictions, and leaderboards.
   - Replace the in-memory hub with **Redis Pub/Sub** across horizontally scaled FastAPI workers.
   - Serve cached scorecards and match lists from Redis alongside CDN caching for read-heavy endpoints.

---

## Documentation & Audit Reports

| Report | Contents |
| --- | --- |
| [PROJECT_AUDIT.md](./PROJECT_AUDIT.md) | Full architecture & contract inspection |
| [UI_UX_IMPROVEMENTS.md](./UI_UX_IMPROVEMENTS.md) | Typography, provider labels, charts & mobile (`375px`) UX fixes |
| [BUG_REPORT.md](./BUG_REPORT.md) | Prioritized defects identified during audit |
| [FIXES_COMPLETED.md](./FIXES_COMPLETED.md) | Summary of implemented backend & frontend repairs |
| [SCORECARD_FIX_REPORT.md](./SCORECARD_FIX_REPORT.md) | Scorecard pipeline, normalization & demo multi-innings fix |
| [CRICKET_API_OPTIMIZATION_REPORT.md](./CRICKET_API_OPTIMIZATION_REPORT.md) | Single-flight dedup, `Retry-After` & caching report |
| [PERFORMANCE_REPORT.md](./PERFORMANCE_REPORT.md) | Bundle sizes, API caching, WS latency & 100k scaling notes |
| [SECURITY_AUDIT.md](./SECURITY_AUDIT.md) | Secret isolation, auth & HTTP header checks |
| [TEST_REPORT.md](./TEST_REPORT.md) | Automated pytest (`24/24`) & live production audit results |
| [DEPLOYMENT_GUIDE.md](./DEPLOYMENT_GUIDE.md) | Render / Railway + Vercel deployment checklist |

---

## Live Deployment

- **Live Web App (Railway):** [https://frontend-production-cfeb7cca.up.railway.app/](https://frontend-production-cfeb7cca.up.railway.app/)
- **Deployment Setup:** Deployed from this monorepo (`backend/` + `frontend/`).
- **Latest Verified Audit (`2026-12-26`):** `0` console errors, `0 / 50` failed requests, `0` mobile (`375×812`) horizontal overflow, dynamic provider labels (`Powered by SportScore` / `CricketData.org`), live SportScore Test scorecards, clean inning label formatting, chart label clearance, deduplicated rate-limit notices, and honest AI grounding badges.

---

## Known Provider Limitations

- **SportScore API** (~10,000 requests/day) supplies real live scores, innings totals, results, schedules, and **full live batting/bowling scorecards** (`match.scorecard.innings[]`) for major/international matches (e.g., *South Africa vs England Test*). Smaller/domestic leagues may only publish team totals without player-level figures — Krikbuzz Live reports that honestly without fabricating stats. Attribution is displayed in the UI (`Powered by SportScore`).
- **CricketData.org** (optional fallback) enforces **100 hits/day** on its free tier (`match_scorecard` consumes **10 hits per call**). Krikbuzz Live mitigates this with persistent SQLite caching, per-match request deduplication, cooldown persistence, and an upcoming-match short-circuit.
- Live ball-by-ball commentary is not provided by free-tier external cricket APIs; the real Match Centre states this honestly instead of fabricating commentary.
