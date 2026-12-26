# Security Audit Report

## Controls Verified
- **Password Storage:** Argon2 hashing (`pwdlib[argon2]`). No plaintext passwords stored or returned.
- **Authentication & RBAC:** JWT (`HS256`) with expiration (`exp`), server-side `fan`/`admin` checks on `POST /api/matches/:id/simulate` (`401` unauth, `403` fan).
- **Secret Isolation:** All secrets (`SECRET_KEY`, `CRICAPI_KEY`, `GROQ_API_KEY`, `ADMIN_EMAIL`, `ADMIN_PASSWORD`) live exclusively in gitignored `backend/.env`.
- **Static Secret Scan:** **CLEAN — 0 leaks** found across `frontend/src`, `frontend/dist/assets`, and `backend/*.py`.
- **HTTP Security Headers:** `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy: strict-origin-when-cross-origin`, `Permissions-Policy`.
- **Git Protection:** `.gitignore` ignores `.env`, `.env.*` (except `.env.example`), `*.pem`, `*.key`, `secrets/`, `credentials/`, `*.db*`. `.gitleaks.toml` and `.githooks/pre-commit` configured.
- **Input & Abuse Protection:** Pydantic validation, SQLAlchemy parameterized queries, chat rate limit (5 msgs / 10s → `429`), AI + rule-based moderation (`422`), unique DB constraint preventing duplicate predictions (`409`).

## Recommendations
- Rotate `CRICAPI_KEY` in the CricketData.org dashboard before public deployment since it was previously shared in chat.
- Install `gitleaks` CLI locally so `.githooks/pre-commit` runs full Gitleaks scanning when you initialize Git.
