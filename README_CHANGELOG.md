# README_CHANGELOG.md

## Summary of Documentation Upgrade (`2026-12-26`)

Updated [README.md](./README.md) against the actual repository source code (`backend/main.py`, `backend/live_scores.py`, `backend/config.py`, `frontend/package.json`, `backend/requirements.txt`, `git ls-files`, and supporting reports). **No application code was modified.**

### Changes Made
1. **Project Introduction:** Added problem statement, Live Demo link (`https://frontend-production-cfeb7cca.up.railway.app/`), GitHub repository link, and verified version badges (`React 18`, `Vite 6`, `Tailwind CSS 4`, `Three.js`, `FastAPI`, `pytest 24/24`).
2. **Screenshots Section:** Created [`docs/screenshots/README.md`](./docs/screenshots/README.md) with a real-screenshot checklist (no fabricated images generated).
3. **Feature Split:** Clearly separated **Implemented** features from **Planned / Not Yet Implemented** items.
4. **Mermaid Diagrams:** Verified fenced `mermaid` blocks for System Architecture, WebSocket Reconnect Replay, Cricket API Caching/Deduplication/Cooldown (updated for **SportScore primary** + CricketData.org fallback), and Predictions Locking & Scoring.
5. **Tech Stack Table:** Verified exact versions from `frontend/package.json` and `backend/requirements.txt`, plus `Dockerfile` and `.github/workflows/pages.yml`.
6. **API Reference:** Audited every `@app.*` route in `backend/main.py`, added realistic JSON request/response examples and error code documentation.
7. **Project Structure:** Updated tree against `git ls-files` (added `Dockerfile`, `.dockerignore`, `.github/workflows/pages.yml`, `docs/screenshots/README.md`).
8. **Cross-Platform Setup:** Added both **Windows (PowerShell)** and **macOS / Linux** commands for cloning, env setup, DB auto-initialization, running backend/frontend, tests, and production build.
9. **Professional Sections:** Added Contributing guidelines, honest License status (no `LICENSE` file yet), qualified 100k-fan scalability notes, and suggested GitHub repository metadata (description, website, topics).
10. **Link & Accuracy Check:** Every internal report link verified against existing tracked files; all test counts (`24/24`), bundle sizes, and live audit numbers match [`TEST_REPORT.md`](./TEST_REPORT.md), [`PERFORMANCE_REPORT.md`](./PERFORMANCE_REPORT.md), and [`SECURITY_AUDIT.md`](./SECURITY_AUDIT.md).

### Screenshots Still Needed
- `docs/screenshots/01-homepage-desktop.png`
- `docs/screenshots/02-live-test-scorecard.png`
- `docs/screenshots/03-demo-match-centre.png`
- `docs/screenshots/04-predictions-leaderboard.png`
- `docs/screenshots/05-ai-match-centre.png`
- `docs/screenshots/06-mobile-view.png`
