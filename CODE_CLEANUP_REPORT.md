# Code Cleanup Report

- **Removed duplicate `frontend/.env`:** Consolidated public frontend env vars into `frontend/.env.local` and `frontend/.env.example`.
- **Removed hardcoded credentials from source:** Removed fallback `SECRET_KEY` in `backend/config.py` and hardcoded bootstrap admin password in `backend/main.py`; loaded strictly from `backend/.env`.
- **Removed internal env-var name mentions from UI copy:** Cleaned `Home.jsx` empty-state helper text so internal env var names are never bundled into `frontend/dist`.
- **Removed stale demo prediction record from SQLite:** Deleted 1 leftover `match_id='demo'` row so real users are accurately ranked on `/leaderboard`.
- **Code-split heavy 3D bundles:** Lazy-loaded `StadiumScene` (`7.69 kB` chunk) and `AIOrbScene` (`1.68 kB` chunk) with `WebGLGuard` fallback.
