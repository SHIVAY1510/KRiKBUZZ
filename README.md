<div align="center">

# KRiKBUZZ LIVE

**Real-Time 3D Cricket Match Centre & Broadcast Platform**

Live scores, sub-second WebSocket ball-by-ball updates, reconnect replay, multi-innings scorecards, interactive 3D visuals, predictions, moderated fan chat, and grounded AI match Q&A.

[![Live Demo](https://img.shields.io/badge/Live_Demo-Railway-0B0D0E?style=for-the-badge&logo=railway&logoColor=white)](https://frontend-production-cfeb7cca.up.railway.app/)
[![GitHub Repo](https://img.shields.io/badge/GitHub-SHIVAY1510%2FKRiKBUZZ-181717?style=for-the-badge&logo=github&logoColor=white)](https://github.com/SHIVAY1510/KRiKBUZZ)
[![FastAPI](https://img.shields.io/badge/FastAPI-009688?style=for-the-badge&logo=fastapi&logoColor=white)](https://fastapi.tiangolo.com/)
[![React 18](https://img.shields.io/badge/React_18-20232A?style=for-the-badge&logo=react&logoColor=61DAFB)](https://react.dev/)
[![Vite 6](https://img.shields.io/badge/Vite_6-646CFF?style=for-the-badge&logo=vite&logoColor=white)](https://vitejs.dev/)
[![Three.js](https://img.shields.io/badge/Three.js-000000?style=for-the-badge&logo=threedotjs&logoColor=white)](https://threejs.org/)
[![Tailwind CSS 4](https://img.shields.io/badge/Tailwind_CSS_4-38B2AC?style=for-the-badge&logo=tailwind-css&logoColor=white)](https://tailwindcss.com/)
[![WebSockets](https://img.shields.io/badge/WebSockets-Realtime-19D879?style=for-the-badge)](https://developer.mozilla.org/en-US/docs/Web/API/WebSockets_API)
[![pytest](https://img.shields.io/badge/pytest-24%2F24%20passing-19D879?style=for-the-badge)](./TEST_REPORT.md)

**[Open Live App →](https://frontend-production-cfeb7cca.up.railway.app/)** · **[View Source →](https://github.com/SHIVAY1510/KRiKBUZZ)** · **[Test Report →](./TEST_REPORT.md)** · **[Security Audit →](./SECURITY_AUDIT.md)**

</div>

---

## Problem Statement

Fans following live cricket on mobile expect scores to update immediately, lost connections to catch up without missing deliveries, scorecards to stay mathematically consistent, and AI insights to cite real match data rather than inventing numbers.

**KRiKBUZZ LIVE** solves this by pairing a **persistent, sequence-numbered WebSocket delivery pipeline** and **centralized quota-protected cricket API manager** with a modern dark 3D sports-broadcast UI.

---

## Screenshots

No fabricated mockups are included. Capture and place real screenshots inside [`docs/screenshots/`](./docs/screenshots/README.md):

| View | Planned File | Description |
| --- | --- | --- |
| Home | `docs/screenshots/01-homepage-desktop.png` | 3D stadium hero, `LIVE DEMO` card, Live/Upcoming/Recent tabs |
| Live Match | `docs/screenshots/02-live-match-centre.png` | WebSocket scoreboard, commentary feed, run progression chart |
| Scorecard | `docs/screenshots/03-live-test-scorecard.png` | Full real batting & bowling tables (`/match/ss-england-vs-south-africa`) |
| AI Match Centre | `docs/screenshots/04-ai-match-centre.png` | `Ask the Match` chat with lazy-loaded 3D AI Orb |
| Predictions | `docs/screenshots/05-predictions.png` | Over-run (`0-5`, `6-10`, `11+`) & match winner prediction cards |
| Leaderboard | `docs/screenshots/06-leaderboard.png` | 3D Gold/Silver/Bronze podium & full standings table |

<!-- Uncomment once real PNG screenshots are captured and committed to docs/screenshots/:
![Home](docs/screenshots/01-homepage-desktop.png)
![Live Match](docs/screenshots/02-live-match-centre.png)
![Scorecard](docs/screenshots/03-live-test-scorecard.png)
![AI Match Centre](docs/screenshots/04-ai-match-centre.png)
![Predictions](docs/screenshots/05-predictions.png)
![Leaderboard](docs/screenshots/06-leaderboard.png)
-->

---

## Features

### Implemented
- **Real Cricket Data (SportScore Primary + CricketData.org Fallback):** Live, Upcoming, and Recent matches powered by **[SportScore](https://sportscore.com)** (~10,000 requests/day; attribution displayed in UI) with optional **CricketData.org** fallback (`CRICAPI_KEY`), smart search (`frontend/src/utils/matchSearch.js`), format filters (`T20`, `ODI`, `Test`), and IST (`Asia/Kolkata`) timestamps.
- **Multi-Innings Scorecards:** Full batting (`R`, `B`, `4s`, `6s`, `SR`, `dismissal`, `not out*`) and bowling (`O`, `M`, `R`, `W`, `Wd`, `NB`, `Econ`) tables with extras breakdown and totals. Parses SportScore's `match.scorecard.innings[]` for major/international matches (e.g., *South Africa vs England Test*) and honestly shows an unavailable state where smaller leagues do not publish player-level figures.
- **Always-Live `demo` Match Simulator:** Independent match (`id: demo`) bowling roughly every `2.5s` (`SIMULATOR_INTERVAL_SECONDS`), persisting every delivery to SQLite, computing authoritative state via `build_match_state()`, handling extras (wides, no-balls, byes, leg-byes), run-outs (excluded from bowler wickets), innings transitions, and 3-highlight innings summaries. Clearly labeled **`LIVE DEMO`**.
- **Real-Time WebSocket Hub & Reconnect Replay:** Per-match `asyncio.Queue` fan-out at `/ws?matchId=<id>&since=<seq>` with strictly increasing `seq` numbers. Clients **subscribe before DB replay**, receive missed deliveries in order, drain buffered live events with `seq` deduplication, and continue streaming live updates.
- **Centralized External API Manager:** Frontend in-flight GET deduplication (`dedupGet`), backend single-flight per-match `asyncio.Lock`, persistent SQLite caching (`cached_scorecards`), `Retry-After` parsing, restart-persistent cooldown circuit breaker, stale-cache fallback during outages, and `0`-hit short-circuit for upcoming matches.
- **Predictions & Leaderboard:** Authenticated over-run predictions (`0-5`, `6-10`, `11+`, locked once the over starts, unique constraint preventing duplicates, `10` exact / `3` adjacent points), match winner predictions (`/predict-winner`), and pending-aware global leaderboard rankings with a Gold/Silver/Bronze 3D podium.
- **Moderated Fan Chat:** Real-time per-match WebSocket chat with server-side rate limiting (`5 messages / 10 seconds → HTTP 429`) and rule + optional Groq LLM abuse moderation (`HTTP 422`).
- **Grounded AI Match Centre:** Non-blocking background ball commentary (`asyncio.create_task`) and `Ask the Match` Q&A grounded strictly in stored SQLite match/scorecard data, with deterministic fallback when no LLM key is configured. Honest status badge distinguishes `Grounded in Official Scorecard` from `Basic Match Data Only`.
- **Cinematic 3D Experience:** Lazy-loaded React Three Fiber nighttime stadium (`StadiumScene.jsx`), rotating crimson cricket ball, glowing AI Orb (`AIOrbScene.jsx`), `WebGLGuard` 2D fallback, and `prefers-reduced-motion` support (`<MotionConfig reducedMotion="user">`).
- **Authentication & Security:** Argon2 password hashing (`pwdlib[argon2]`), JWT `HS256` tokens with expiration, server-side `fan`/`admin` RBAC, security headers middleware, strict CORS allowlist, backend-only secrets, `.gitignore`, `.gitleaks.toml`, and `.githooks/pre-commit`.
- **PWA Shell:** Web app manifest (`frontend/public/manifest.json`) and service worker (`frontend/public/sw.js`).

### Planned / Not Yet Implemented
- Route-level `React.lazy` code splitting to shrink the main JS bundle below 500 kB.
- Dedicated `/series/:slug` and `/teams/:slug` profile pages (currently cards link to a sample match).
- **Redis Pub/Sub** multi-instance WebSocket scaling (G1) and pooled **PostgreSQL** migration for 100k-fan traffic.
- Automated `push` notifications for wickets.
- Dedicated open-source `LICENSE` file.

---

## System Architecture

```mermaid
flowchart LR
    U["Fan Client (Browser / Mobile)<br/>React 18 + Vite 6 + R3F + Framer Motion"]
    API["FastAPI Backend<br/>REST API + Auth + Security Headers"]
    WS["WebSocket Hub<br/>/ws?matchId=...&since=seq"]
    SIM["Demo Ball Simulator<br/>Independent (~2.5s interval)"]
    MGR["Centralized API Manager<br/>Dedup + Cooldown + Retry-After"]
    DB[("SQLite (WAL Mode)<br/>Users, Matches, Balls, Predictions,<br/>Chat, CachedScorecard")]
    SS["SportScore API (Primary)<br/>+ CricketData.org Fallback"]
    AI["Groq LLM (Optional)<br/>+ Deterministic Fallback"]

    U <-->|"REST (HTTPS / JSON)"| API
    U <-->|"Realtime (WS / WSS)"| WS
    API --> DB
    API --> MGR
    MGR <-->|"Cache Read / Write"| DB
    MGR -->|"Quota-Protected Fetch"| SS
    SIM -->|"Persist Delivery"| DB
    SIM -->|"Broadcast seq"| WS
    SIM -.->|"Non-blocking"| AI
    API -->|"Q&A / Moderation"| AI
    WS -.->|"Missed-ball Replay"| DB
```

---

## Core Workflows

### 1. WebSocket Connect & Missed-Ball Reconnect Replay

```mermaid
sequenceDiagram
    participant C as Fan Client
    participant WS as FastAPI /ws Hub
    participant DB as SQLite Balls Table
    participant SIM as Ball Simulator

    C->>WS: Connect /ws?matchId=demo&since=42
    WS->>WS: Subscribe asyncio.Queue BEFORE DB read
    Note over SIM,WS: New ball seq=45 may arrive during DB query
    SIM-->>WS: Buffer live event (seq=45)
    WS->>DB: SELECT * FROM balls WHERE seq > 42 ORDER BY seq ASC
    DB-->>WS: Return [seq 43, seq 44]
    WS-->>C: Send seq 43, seq 44
    WS->>WS: Drain buffer (skip seq <= last_sent_seq)
    WS-->>C: Send seq 45
    SIM-->>WS: Live ball seq=46
    WS-->>C: Send seq 46 (< 1s for 50 clients in test)
```

### 2. External Cricket API Caching, Deduplication & Cooldown

```mermaid
flowchart TD
    REQ["GET /api/matches/{id}/scorecard"] --> FD["Frontend dedupGet()<br/>(shares in-flight promise)"]
    FD --> MEM{"Fresh in Memory<br/>or SQLite Cache?"}
    MEM -->|"Yes"| OK["Return Cached Scorecard<br/>(0 external calls)"]
    MEM -->|"No"| UP{"Match category<br/>== upcoming?"}
    UP -->|"Yes"| NS["Return scorecard_status: not_started<br/>(0 external calls)"]
    UP -->|"No"| PROV{"source == sportscore?"}
    PROV -->|"Yes"| SS["GET sportscore.com/api/widget/match/<br/>(parse match.scorecard.innings[])"]
    PROV -->|"No"| LOCK["Per-match asyncio.Lock<br/>(single-flight dedup)"]
    LOCK --> CD{"Persisted Cooldown<br/>Active in SQLite?"}
    CD -->|"Yes"| STALE["Return Stale Cache if available<br/>else rate_limited + cooldown timer"]
    CD -->|"No"| CALL["GET api.cricapi.com/v1/match_scorecard"]
    CALL --> RESP{"HTTP 429 or<br/>Quota/Block Reason?"}
    RESP -->|"Yes"| SETCD["Parse Retry-After & Persist<br/>Cooldown in SQLite"] --> STALE
    RESP -->|"200 Success"| SAVE["Normalize & Persist in SQLite + Memory"] --> FRESH["Return Fresh Scorecard"]
```

### 3. Over Prediction Locking, Scoring & Leaderboard

```mermaid
flowchart LR
    P1["POST /api/matches/{id}/predictions<br/>{innings, over, bucket}"]
    P2{"Over already<br/>started?"}
    P3["HTTP 400: Locked"]
    P4{"Duplicate<br/>(match,user,inn,over)?"}
    P5["HTTP 409: Conflict"]
    P6["Insert Prediction<br/>(is_scored = false)"]
    P7["Legal ball completes over<br/>in simulator.py"]
    P8["Score: Exact = 10 pts<br/>Adjacent = 3 pts | Else = 0"]
    P9["Broadcast over_complete<br/>& refresh Leaderboard"]

    P1 --> P2
    P2 -->|"Yes"| P3
    P2 -->|"No"| P4
    P4 -->|"Yes"| P5
    P4 -->|"No"| P6
    P6 -.-> P7
    P7 --> P8 --> P9
```

---

## Technology Stack

| Layer | Technologies (Verified from `package.json` & `requirements.txt`) |
| --- | --- |
| **Frontend** | React `18.3.1`, Vite `6.0.5`, React Router `7.1.1`, Tailwind CSS `4.0.0`, Framer Motion `15.0.3`, Recharts `2.15.0`, Lucide React `0.468.0`, Axios `1.7.9` |
| **3D Graphics** | Three.js `0.188.0`, React Three Fiber `8.18.0`, `@react-three/drei` `9.122.0` |
| **Backend** | FastAPI, Uvicorn (`uvicorn[standard]`), Pydantic Settings, SQLAlchemy, HTTPX, `email-validator`, `python-multipart` |
| **Auth & Security** | `pwdlib[argon2]` (Argon2 hashing), `python-jose[cryptography]` (JWT `HS256`) |
| **Database** | SQLite (WAL mode) locally / configurable `DATABASE_URL` via SQLAlchemy |
| **Realtime** | Native FastAPI WebSockets (`websockets`) with per-match `asyncio.Queue` pub/sub |
| **AI (Optional)** | `groq` SDK for commentary, Q&A & chat moderation (deterministic SQLite fallback when unset) |
| **Cricket Providers** | **SportScore API** (primary, backend-only `SPORTSCORE_API_KEY`) · **CricketData.org** (optional fallback, `CRICAPI_KEY`) · ESPNcricinfo live RSS (fallback when no keys set) |
| **Deployment** | Railway (`Dockerfile` single-service monorepo), GitHub Pages (`.github/workflows/pages.yml`), Vercel (`frontend/vercel.json`), Render/Procfile (`backend/Procfile`) |
| **Testing** | `pytest` (24 automated tests) |

---

## API Reference

Verified directly against decorators in [`backend/main.py`](./backend/main.py).

| Method | Endpoint | Auth | Provider / Source | Description |
| --- | --- | --- | --- | --- |
| `GET` | `/api/health` | Public | Internal | Health check → `{ "status": "ok" }` |
| `POST` | `/api/auth/signup` | Public | SQLite | Register `fan` account (`201` / `409` duplicate) |
| `POST` | `/api/auth/login` | Public | SQLite | Authenticate user (`200` / `401` invalid) |
| `GET` | `/api/auth/me` | Bearer | SQLite | Current authenticated user profile |
| `GET` | `/api/matches` | Public | Internal / SQLite | Internal live matches (incl. `demo`) |
| `GET` | `/api/matches/live` | Public | SportScore (primary) / CricketData.org | Real live matches |
| `GET` | `/api/matches/upcoming` | Public | SportScore (primary) / CricketData.org | Real upcoming fixtures |
| `GET` | `/api/matches/recent` | Public | SportScore (primary) / CricketData.org | Real completed results |
| `GET` | `/api/matches/refresh` | Public | SportScore (primary) / CricketData.org | Cooldown-protected manual provider refresh |
| `GET` | `/api/matches/{match_id}` | Public | Internal (`demo`) / SportScore / CricketData.org | Match summary/state |
| `GET` | `/api/matches/{match_id}/scorecard` | Public | Internal (`demo`) / SportScore / CricketData.org | Normalized multi-innings scorecard & status |
| `GET` | `/api/matches/{match_id}/balls?since=<seq>` | Public | SQLite (`demo`) | Stored deliveries with `seq > since` |
| `WS` | `/ws?matchId=<id>&since=<seq>` | Public | Internal WS Hub + SQLite | Live ball stream with missed-ball replay |
| `POST` | `/api/matches/{match_id}/predictions` | Bearer | SQLite (`demo`) | Next-over bucket (`0-5`, `6-10`, `11+`) |
| `GET` | `/api/matches/{match_id}/predictions` | Bearer | SQLite | Current user's predictions for a match |
| `POST` | `/api/matches/{match_id}/predict-winner` | Bearer | SQLite + Real Match Cache | Predict winner for a real live/upcoming match |
| `GET` | `/api/predictions/me` | Bearer | SQLite | All user over & winner predictions |
| `GET` | `/api/leaderboard` | Public | SQLite | Global pending-aware rankings |
| `GET` | `/api/matches/{match_id}/leaderboard` | Public | SQLite | Match-specific prediction rankings |
| `GET` | `/api/matches/{match_id}/chat` | Public | SQLite | Recent 50 chat messages |
| `POST` | `/api/matches/{match_id}/chat` | Bearer | SQLite + Groq (optional) | Post chat (`422` moderation, `429` rate limit) |
| `POST` | `/api/matches/{match_id}/ask` | Public | SQLite + Groq (optional) | Grounded Q&A → `{ "answer": "..." }` |
| `POST` | `/api/matches/{match_id}/simulate` | **Admin** | Internal Simulator | Force one delivery (`401` unauth, `403` fan) |
| `GET` | `/api/live-scores` | Public | SportScore / CricketData.org | Unified live/upcoming/recent payload |
| `GET` | `/api/real-matches/{live,upcoming,recent,refresh}` | Public | SportScore / CricketData.org | Real-match routes (mirrored under `/api/matches/*`) |

### Example Requests & Responses

**Signup (`POST /api/auth/signup`):**
```json
// Request
{ "email": "fan@example.com", "password": "Password123!", "name": "Test Fan" }

// Response (201 Created)
{
  "token": "<jwt-token>",
  "user": { "id": 1, "email": "fan@example.com", "name": "Test Fan", "role": "fan" }
}
```

**Submit Over Prediction (`POST /api/matches/demo/predictions`, Bearer token):**
```json
// Request
{ "innings": 1, "over": 15, "bucket": "6-10" }

// Response (201 Created)
{
  "prediction": {
    "id": 12, "match_id": "demo", "innings": 1, "over": 15,
    "bucket": "6-10", "is_scored": false, "points_awarded": 0
  }
}
```
*Errors:* `400` if the over already started (locked) · `409` if duplicate prediction for the same innings & over · `401` if unauthenticated.

**Ask the Match (`POST /api/matches/ss-england-vs-south-africa/ask`):**
```json
// Request
{ "question": "Who is the top scorer?" }

// Response (200 OK)
{
  "answer": "Top scorer: Temba Bavuma with 84 runs off 193 balls (10 fours, 0 sixes)."
}
```

**Error Codes Used:** `400` (locked over / invalid team) · `401` (missing/invalid credentials) · `403` (admin-only endpoint) · `404` (match not found) · `409` (duplicate email/prediction) · `422` (validation failure or blocked chat moderation) · `429` (chat rate limit > 5 msgs / 10s).

---

## Project Structure

```text
KRiKBUZZ/
├── Dockerfile                  # Single-service container build (Railway)
├── .dockerignore
├── .github/workflows/pages.yml # GitHub Pages frontend deployment workflow
├── .gitleaks.toml              # Secret scanning rules
├── .githooks/pre-commit        # Pre-commit secret guard
├── .gitignore
├── backend/
│   ├── main.py                 # FastAPI routes, WS endpoint, CORS, security headers, SPA fallback
│   ├── live_scores.py          # SportScore (primary) & CricketData.org manager, cache & cooldown
│   ├── simulator.py            # Demo ball simulator & authoritative build_match_state()
│   ├── websocket.py            # Per-match asyncio.Queue pub/sub connection manager
│   ├── ai.py                   # Async commentary, grounded Q&A & chat moderation
│   ├── auth.py                 # Argon2 hashing, JWT helpers & RBAC dependencies
│   ├── config.py               # pydantic-settings config + startup validation
│   ├── database.py             # SQLAlchemy engine & SQLite WAL session setup
│   ├── models.py               # User, Match, Ball, Prediction, MatchPrediction, CachedScorecard, ChatMessage
│   ├── requirements.txt
│   ├── Procfile
│   └── .env.example
├── frontend/
│   ├── src/
│   │   ├── App.jsx             # Router (basename support), MotionConfig, layout
│   │   ├── main.jsx            # Entrypoint & service worker registration
│   │   ├── pages/              # Home, DemoMatchCentre, Match, SeriesPage, TeamsPage, PredictionsPage, LeaderboardPage, Login, Signup
│   │   ├── components/         # Scoreboard, Scorecard, BallFeed, Predictions, Leaderboard, FanChat, AskMatch, LiveTicker, Navbar, EventBanner, TeamBadge
│   │   ├── components/three/   # Lazy-loaded StadiumScene, AIOrbScene, WebGLGuard
│   │   ├── services/api.js     # Axios client with in-flight GET dedupGet()
│   │   └── utils/matchSearch.js# Team alias, normalization & relevance ranking search
│   ├── public/                 # manifest.json, sw.js, stadium-hero.jpg
│   ├── vite.config.js
│   ├── vercel.json
│   └── .env.example
├── tests/                      # 24 pytest tests (API, security, scoring, WS load, caching)
└── docs/screenshots/README.md  # Checklist for adding real app screenshots
```

---

## Local Setup & Installation

### 1. Clone the Repository

```bash
git clone https://github.com/SHIVAY1510/KRiKBUZZ.git
cd KRiKBUZZ
```

### 2. Configure Environment Variables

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

Generate a strong `SECRET_KEY`:
```bash
python -c "import secrets; print(secrets.token_hex(32))"
```

Key `backend/.env` variables (never commit `.env`):
```env
APP_ENV=development
SECRET_KEY=<64-char-random-hex>
SPORTSCORE_API_KEY=<your_sportscore_api_key>
CRICAPI_KEY=<optional_cricketdata_org_fallback_key>
GROQ_API_KEY=<optional_groq_api_key>
ADMIN_EMAIL=<admin_email>
ADMIN_PASSWORD=<strong_password>
ENABLE_DEMO_SIMULATOR=true
DATABASE_URL=sqlite:///./krikbuzz.db
FRONTEND_URL=http://localhost:5173
```

Key `frontend/.env.local` variables (**never** put secret API keys in `VITE_*` variables):
```env
VITE_API_URL=http://localhost:8000
VITE_WS_URL=ws://localhost:8000
```

### 3. Run the Backend (Database auto-initializes on startup)

SQLAlchemy runs `Base.metadata.create_all(bind=engine)` during FastAPI lifespan startup and seeds the `demo` match (when `ENABLE_DEMO_SIMULATOR=true`) and optional admin user.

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

- Backend API: `http://127.0.0.1:8000`
- Swagger Docs: `http://127.0.0.1:8000/docs`

### 4. Run the Frontend

```bash
cd frontend
npm install
npm run dev -- --host 127.0.0.1 --port 5173
```

- Frontend App: `http://127.0.0.1:5173`

### 5. Run Tests & Production Build

**Windows (PowerShell):**
```powershell
cd backend
.\venv\Scripts\python.exe -m pytest ..\tests -v

cd ..\frontend
npm run build
```

**macOS / Linux:**
```bash
cd backend
./venv/bin/pytest ../tests -v

cd ../frontend
npm run build
```

---

## Testing, Performance & Security Summary

- **Automated tests ([`TEST_REPORT.md`](./TEST_REPORT.md)):** **`24/24` passed** (`15.26s`), including scoring invariants (`13.6`/`14.0`, extras, run-outs), HTTP 429 `Retry-After` + stale cache preservation, 5-way concurrent request deduplication, chat `422`/`429`, and **50-client WebSocket fan-out (< 1.0s)** + reconnect replay.
- **Production build ([`PERFORMANCE_REPORT.md`](./PERFORMANCE_REPORT.md)):** `npm run build` passed (`3120` modules; lazy-loaded `AIOrbScene`: `1.68 kB`, `StadiumScene`: `7.69 kB`, main chunk: `963.11 kB`).
- **Live audit (`2026-12-26` on Railway):** `0` console errors, `0 / 50` failed requests, `0` mobile horizontal overflow at `375×812`.
- **Security ([`SECURITY_AUDIT.md`](./SECURITY_AUDIT.md)):** `0` tracked `.env`/`.db`/key files, `0` secret pattern hits across `71` tracked files, Argon2 hashing, JWT expiration, RBAC, security headers, and isolated dummy test credentials.

---

## Scalability Notes (Tested vs. Target Capacity)

- **Tested capacity:** **50 simultaneous WebSocket clients** receiving live ball events in **`< 1.0s`** with missed-ball reconnect replay (`tests/test_websocket_load.py`).
- **Scaling target (not yet load-tested):** **100,000 concurrent fans**.
1. **What breaks first:** SQLite single-writer contention and the single-process in-memory WebSocket hub.
2. **Recommended production path:** Pooled **PostgreSQL** for deliveries/predictions/leaderboards, **Redis Pub/Sub** across horizontally scaled FastAPI workers, and Redis/CDN caching for read-heavy scorecards and match lists.

---

## Documentation & Audit Reports

| Report | Contents |
| --- | --- |
| [PROJECT_AUDIT.md](./PROJECT_AUDIT.md) | Architecture & API contract audit |
| [UI_UX_IMPROVEMENTS.md](./UI_UX_IMPROVEMENTS.md) | Provider labels, chart spacing & mobile (`375px`) UX fixes |
| [BUG_REPORT.md](./BUG_REPORT.md) | Prioritized defects identified during audits |
| [FIXES_COMPLETED.md](./FIXES_COMPLETED.md) | Summary of backend & frontend repairs |
| [SCORECARD_FIX_REPORT.md](./SCORECARD_FIX_REPORT.md) | Scorecard normalization & demo multi-innings fix |
| [CRICKET_API_OPTIMIZATION_REPORT.md](./CRICKET_API_OPTIMIZATION_REPORT.md) | Deduplication, `Retry-After` & caching report |
| [PERFORMANCE_REPORT.md](./PERFORMANCE_REPORT.md) | Bundle sizes, API caching, WS latency & scaling notes |
| [SECURITY_AUDIT.md](./SECURITY_AUDIT.md) | Secret isolation, auth & security headers audit |
| [TEST_REPORT.md](./TEST_REPORT.md) | Automated pytest (`24/24`) & live audit results |
| [DEPLOYMENT_GUIDE.md](./DEPLOYMENT_GUIDE.md) | Railway / Render / Vercel deployment checklist |
| [README_CHANGELOG.md](./README_CHANGELOG.md) | Documentation changes & verification log |

---

## Known Limitations

- **SportScore API coverage:** ~10,000 requests/day; full live batting & bowling scorecards (`match.scorecard.innings[]`) are provided for major/international matches (e.g., *South Africa vs England Test*), while smaller/domestic leagues may only include team totals. Attribution is displayed in the UI (`Powered by SportScore`).
- **CricketData.org fallback quota:** Free tier enforces **100 hits/day** (`match_scorecard` uses `10` hits/call).
- **Ball-by-ball commentary:** Not supplied on free external API tiers; the real Match Centre states this honestly instead of fabricating commentary.

---

## Contributing

1. Fork the repository and create a feature branch (`git checkout -b feat/your-feature`).
2. Keep secrets out of commits (never commit `.env`, `.env.local`, or `*.db`).
3. Ensure `pytest ../tests -v` and `npm run build` pass before opening a pull request.
4. Open a pull request describing the change and verification performed.

## License

No `LICENSE` file is currently included in this repository. Add a license (e.g., MIT) before accepting external open-source contributions.

---

## Suggested GitHub Repository Metadata

- **Description:** `Real-time 3D cricket match centre built with FastAPI, React, Three.js & WebSockets — live SportScore & CricketData scores, reconnect replay, multi-innings scorecards, predictions, moderated chat & grounded AI Q&A.`
- **Website:** `https://frontend-production-cfeb7cca.up.railway.app/`
- **Topics:** `cricket` `fastapi` `react` `vite` `tailwindcss` `threejs` `react-three-fiber` `websockets` `sports-analytics` `sqlite` `jwt-authentication` `pwa` `framer-motion`
