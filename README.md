# Krikbuzz Live

A real-time, 3D-enhanced cricket platform powered by **FastAPI**, **React + Vite**, **Tailwind CSS**, **Three.js / React Three Fiber**, **Framer Motion**, and the official **CricketData.org** API.

## Key Features
- **Real Cricket Data (No Fake Demo Matches in Production):** Live, Upcoming, and Recent Results powered by CricketData.org (`/v1/currentMatches`, `/v1/matches`, `/v1/match_info`, `/v1/match_scorecard`) with 5-minute backend caching, exponential-backoff retries, and IST (`Asia/Kolkata`) timestamps.
- **Cinematic 3D Stadium Homepage:** Lazy-loaded Three.js nighttime cricket stadium with floodlights, stumps & bails, rotating glossy red leather cricket ball, floating 3D featured match card, WebGL fallback, and `prefers-reduced-motion` support.
- **Full Multi-Innings Scorecard:** Real batting (`R, B, 4s, 6s, SR`) and bowling (`O, M, R, W, Econ`) tables per innings.
- **Grounded AI Match Centre:** Lazy-loaded glowing 3D AI Orb answering questions strictly from verified scorecard data (never invents statistics).
- **Predictions & 3D Leaderboard:** Authenticated Match Winner predictions (`POST /api/matches/{id}/predict-winner`), duplicate/lock protection, and Gold/Silver/Bronze **3D Podium** leaderboard with accuracy percentages.
- **Security Hardening:** Argon2 password hashing, JWT authentication with expiration, RBAC (`fan`/`admin`), security HTTP headers (`nosniff`, `DENY`, `strict-origin-when-cross-origin`), backend-only API keys, `.gitignore` + `.gitleaks.toml` + `.githooks/pre-commit`.

## Environment Setup

### Backend (`backend/.env`)
Copy [backend/.env.example](backend/.env.example) to `backend/.env` and configure:
```env
APP_ENV=development
SECRET_KEY=<64-char-random-hex>
CRICAPI_KEY=<your_cricketdata_org_key>
GROQ_API_KEY=<optional_groq_key>
ADMIN_EMAIL=<admin_email>
ADMIN_PASSWORD=<strong_password>
ENABLE_DEMO_SIMULATOR=false
DATABASE_URL=sqlite:///./krikbuzz.db
FRONTEND_URL=http://localhost:5173
```

### Frontend (`frontend/.env.local`)
Copy [frontend/.env.example](frontend/.env.example) to `frontend/.env.local`:
```env
VITE_API_URL=http://localhost:8000
VITE_WS_URL=ws://localhost:8000
```
*(Never put API keys or secrets in `VITE_*` variables.)*

## Local Development

### 1. Backend
```powershell
cd backend
.\venv\Scripts\Activate.ps1
uvicorn main:app --reload --port 8000
```
- API: `http://localhost:8000`
- Swagger Docs: `http://localhost:8000/docs`

### 2. Frontend
```powershell
cd frontend
npm run dev
```
- App: `http://localhost:5173`

### 3. Tests
```powershell
cd backend
.\venv\Scripts\pytest.exe ..\tests -v
```

## Production Deployment
- **Backend (Render / Railway):** Use `backend/Procfile` (`uvicorn main:app --host 0.0.0.0 --port ${PORT:-8000}`). Set `APP_ENV=production`, a strong `SECRET_KEY` (32+ chars), managed PostgreSQL `DATABASE_URL`, `CRICAPI_KEY`, `ENABLE_DEMO_SIMULATOR=false`, and `FRONTEND_URL` to your deployed Vercel URL.
- **Frontend (Vercel):** Uses `frontend/vercel.json` for SPA routing. Set `VITE_API_URL` and `VITE_WS_URL` to your HTTPS/WSS backend domain.

## Known Provider Limitations
- CricketData.org's free tier enforces a **100 hits/day** quota (mitigated by 5-minute backend caching on match lists, info, and scorecards).
- Ball-by-ball commentary is not supplied by CricketData.org for free-tier matches; the Match Centre displays an honest provider notice instead of inventing commentary.
