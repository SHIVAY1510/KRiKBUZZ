# Krikbuzz Live — Bug Report & Audit Summary

## Identified Bugs & Root Causes

| ID | Severity | Component | Root Cause | Status |
| :--- | :--- | :--- | :--- | :--- |
| **BUG-01** | High | `backend/live_scores.py` | **Concurrent cold-start cache stampede:** `Home.jsx` fires `live()`, `upcoming()`, and `recent()` in parallel (doubled in React StrictMode). Without an `asyncio.Lock`, all concurrent requests saw an empty cache and hit CricketData.org simultaneously — risking slow `10s` axios timeouts (`"Could not reach matches API"`) and burning free-tier quota (100 hits/day). | **Fixed** with `_cache_lock` single-flight coalescing |
| **BUG-02** | High | `frontend/src/pages/Home.jsx` | **Featured match priority reversed:** Selected `liveMatches[0] || recentMatches[0] || upcomingMatches[0]`, displaying a completed match instead of an upcoming fixture when no match was live. | **Fixed** to `liveMatches[0] || upcomingMatches[0] || recentMatches[0]` |
| **BUG-03** | Medium | `frontend/src/pages/Home.jsx` | **Generic API error & empty state messages:** Showed `"Could not reach matches API."` instead of actionable user-friendly messages and retry state. | **Fixed** with clear copy and Retry button |
| **BUG-04** | Medium | `frontend/src/services/api.js` | **Client timeout too tight (10s) for cold upstream retries:** When backend performed exponential backoff retries against CricketData.org, the frontend aborted early. | **Fixed** (increased axios timeout to `20000ms` on match endpoints) |
| **BUG-05** | Low | `backend/live_scores.py` | **Duplicate upstream fetches on startup / refresh:** Already resolved via 5-minute TTL cache + single-flight lock. | **Fixed** |

## Verification Plan
1. Run `pytest` across all 16 backend, scoring, real-match, and WebSocket load tests.
2. Rebuild frontend with `npm run build`.
3. Restart backend cleanly and verify single-flight caching via backend logs & browser QA.
