# SECURITY_AUDIT.md — KRiKBUZZ LIVE

**Date:** `2026-12-26`

## 1. Repository & Secret Isolation
- **Tracked files audited:** `71`
- **Sensitive files tracked (`.env`, `.db`, `.pem`, `.key`, `venv/`, `node_modules/`, `dist/`):** `0`
- **Secret pattern scan across tracked source/config/docs:**
  - Google/Gemini (`AIza...`): `0`
  - Groq (`gsk_...`): `0`
  - SportScore (`ss_live_...`): `0`
  - Render (`rnd_...`): `0`
  - OpenAI (`sk-...`): `0`
  - Private key blocks: `0`
- **Isolated test credentials:** `tests/test_api_and_security.py`, `tests/test_scoring_invariants.py`, and `tests/test_websocket_load.py` use dummy `test-admin@example.com` credentials instead of local `.env` values.

## 2. Authentication, Authorization & API Security
- **Password hashing:** Argon2 (`pwdlib[argon2]`).
- **Session tokens:** JWT `HS256` with expiration (`JWT_EXPIRE_MINUTES`).
- **Startup validation:** `backend/config.py` fails safely if `SECRET_KEY` is missing (or `< 32` chars in `production`).
- **RBAC:** `POST /api/matches/{id}/simulate` enforces server-side `admin` role (`401` unauthenticated, `403` fan).
- **Predictions:** User ID derived strictly from JWT token; duplicate submissions blocked by DB unique constraints (`409`).
- **Chat security:** Rate limit (`5 msgs / 10s → HTTP 429`) + rule/AI moderation (`HTTP 422`).
- **HTTP security headers:** `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy: strict-origin-when-cross-origin`, `Permissions-Policy`.
- **CORS:** Explicitly restricted to configured `FRONTEND_URL`, `https://shivay1510.github.io`, `http://localhost:5173`, and `http://127.0.0.1:5173`.
- **Backend-only external keys:** `SPORTSCORE_API_KEY`, `CRICAPI_KEY`, and `GROQ_API_KEY` are never exposed via `VITE_*` variables or API responses.

## 3. Recommended Key Rotations
Because the following keys were shared in chat during setup/debugging, rotate them before broad public release:
1. `SPORTSCORE_API_KEY` (update in `backend/.env` and Railway Variables)
2. `CRICAPI_KEY` (update in `backend/.env` and Railway Variables)
3. Render API key (revoke in Render **Account Settings → API Keys**)
4. Local `ADMIN_PASSWORD` (rotate from the earlier git commit `be8ad64`)
