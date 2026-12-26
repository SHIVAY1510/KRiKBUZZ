# Deployment Guide

## Architecture
- **Frontend:** Vercel (`frontend/vercel.json` handles SPA rewrites).
- **Backend:** Render or Railway (`backend/Procfile`).
- **Database:** Managed PostgreSQL (replace SQLite `DATABASE_URL` in production).
- **Optional Scaling (G1):** Managed Redis (`REDIS_URL`) for multi-instance WebSocket Pub/Sub at high concurrency.

## Environment Variables

### Backend (set in Render/Railway Secret Manager — never upload `.env`)
- `APP_ENV=production`
- `SECRET_KEY` (generate 64 hex chars: `python -c "import secrets; print(secrets.token_hex(32))"`)
- `DATABASE_URL` (PostgreSQL connection string)
- `CRICAPI_KEY` (CricketData.org API key)
- `GROQ_API_KEY` (optional, for live LLM commentary/moderation/Q&A)
- `ADMIN_EMAIL` / `ADMIN_PASSWORD` (bootstrap admin credentials)
- `ENABLE_DEMO_SIMULATOR=true` (for always-live evaluation `demo` match) or `false` (real-data-only mode)
- `FRONTEND_URL` (exact deployed Vercel HTTPS URL for CORS)

### Frontend (set in Vercel Project Settings)
- `VITE_API_URL=https://<your-backend-domain>`
- `VITE_WS_URL=wss://<your-backend-domain>`

## Local Run Commands
```powershell
# Backend
cd backend
.\venv\Scripts\Activate.ps1
uvicorn main:app --host 127.0.0.1 --port 8000

# Frontend
cd frontend
npm run dev -- --host 127.0.0.1 --port 5173

# Tests
cd backend
.\venv\Scripts\pytest.exe ..\tests -v
```
