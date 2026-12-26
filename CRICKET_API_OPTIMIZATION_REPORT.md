# CRICKET_API_OPTIMIZATION_REPORT.md

## 1. Root Cause Analysis

The CricketData.org rate-limit error (`"CricketData.org rate limit / daily quota reached (~15 min cooldown remaining)"`) was triggered by exhausting CricketData.org's free-tier quota (**100 hits/day**) and amplified by **5 duplicate-request and caching gaps**:

1. **No Per-Match Single-Flight Deduplication (`backend/live_scores.py`)**: Concurrent calls to `get_real_match_scorecard(match_id)` or `get_real_match_info(match_id)` for the same match ID each fired a separate outbound request to CricketData.org.
2. **Sequential Double-Hit on Rate Limit (`_fetch_from_cricapi`)**: When `/v1/currentMatches` returned HTTP 429 or a `"Blocked"` / `"hits limit"` JSON reason, the fetcher still executed a second call to `/v1/matches`, wasting quota directly into a lockout.
3. **`Retry-After` Header Ignored (`_get_json_with_retry`)**: HTTP 429 responses discarded the `Retry-After` header instead of honoring the provider's exact cooldown duration.
4. **Short Cold-Start TTL After Restart**: On restart, `get_real_matches()` set `_cache["ts"] = now_mono - _CACHE_TTL + 60.0`, forcing a fresh external fetch 60 seconds after every restart even when the persisted SQLite match list was still fresh.
5. **Frontend Duplicate Requests & Cache Wipe (`frontend/src/services/api.js`, `frontend/src/pages/Match.jsx`)**:
   - No in-flight GET request deduplication (React 18 `<StrictMode>` double-mounts doubled concurrent calls on load).
   - `Match.jsx` fired a redundant `matchApi.balls(id, 0)` call on real CricketData.org matches.
   - Retrying a scorecard during cooldown wiped previously fetched batting/bowling stats instead of keeping cached data visible with a subtle stale notice.

---

## 2. Duplicate Requests Identified & Eliminated

| Source | Before | After |
| --- | --- | --- |
| React `<StrictMode>` / concurrent mount GETs | 2 identical requests per endpoint | **1** shared in-flight promise (`dedupGet`) |
| 5 concurrent `/api/matches/{id}/scorecard` calls | 5 outbound CricketData.org calls | **1** outbound call (single-flight lock) |
| Rate-limited match-list refresh | 2 calls (`currentMatches` + `matches`) | **1** call (fail-fast on HTTP 429 / block reason) |
| Real match page load (`Match.jsx`) | 3 calls (`get`, `scorecard`, `balls`) | **2** calls (`get`, `scorecard`; skips `balls` for `cricapi`) |
| Server restart with fresh SQLite cache | Re-fetched after 60s | Respects true `fetched_at_epoch` TTL |

---

## 3. Caching & Cooldown Implementation

- **Centralized Request Gate (`_cricapi_request` in `backend/live_scores.py`):**
  - Checks SQLite-persisted cooldown (`__provider_cooldown__`) before every outbound request.
  - Reads `Retry-After` header (integer seconds or HTTP-date, clamped to `60s–3600s`) on HTTP 429.
  - Detects CricketData.org JSON failure reasons (`blocked`, `rate limit`, `hits limit`, `exceeded`) and persists the cooldown across restarts.
  - Tracks counters via `get_api_stats()` (`requests_sent`, `cache_hits`, `dedup_hits`, `rate_limit_hits`, `cooldown_remaining_seconds`).
- **Persistent Scorecard Caching (`CachedScorecard` in SQLite):**
  - Completed match scorecards cached for **24 hours** (`_SCORECARD_COMPLETED_TTL = 86400s`).
  - Live match scorecards and match lists cached for **15 minutes** (`_CACHE_TTL = 900s`).
  - True age tracked via `fetched_at_epoch`.
  - During cooldown or provider outage, the last successfully fetched scorecard is returned with `is_stale: true`, `refresh_status: "rate_limited"`, and `updated_at_ist` instead of an empty error.
- **Frontend Cache Preservation (`frontend/src/pages/Match.jsx`):**
  - Keeps existing batting/bowling figures visible if a manual retry hits cooldown or fails.
  - Shows a subtle amber notice with last updated time and remaining cooldown.
  - Shows an honest unavailable state with Retry button only when no cached scorecard exists.
- **Demo Match Independence:**
  - The `demo` match simulator (`backend/simulator.py`) runs entirely on local SQLite + WebSockets and has **zero dependency** on CricketData.org.

---

## 4. Files Modified

- [live_scores.py](file:///C:/Users/acer/.gemini/antigravity/scratch/krikbuzz-live/backend/live_scores.py) — Added `_cricapi_request`, `_parse_retry_after`, `_get_endpoint_lock`, `get_api_stats`, fail-fast batch fetch, true `fetched_at_epoch` hydration, per-match single-flight deduplication, and stale-cache fallback.
- [api.js](file:///C:/Users/acer/.gemini/antigravity/scratch/krikbuzz-live/frontend/src/services/api.js) — Added in-flight `dedupGet()` wrapper for all GET API calls.
- [Match.jsx](file:///C:/Users/acer/.gemini/antigravity/scratch/krikbuzz-live/frontend/src/pages/Match.jsx) — Preserved cached scorecard stats on retry failures, removed redundant `balls` request for real matches, and added stale-cache notice banner.
- [test_scorecard_pipeline.py](file:///C:/Users/acer/.gemini/antigravity/scratch/krikbuzz-live/tests/test_scorecard_pipeline.py) — Added tests for HTTP 429 `Retry-After` handling with stale-cache preservation and 5-way concurrent request deduplication.

---

## 5. Test Results

- **Backend pytest suite (`..\tests`):** **`24/24` passed in `9.84s`**, including:
  - Normal API response & alternate-field normalization
  - HTTP 429 `Retry-After` parsing & cooldown activation
  - Persisted cooldown surviving memory reset
  - Stale cached scorecard preserved during HTTP 429 cooldown
  - 5 concurrent scorecard requests deduplicated to **1** provider call
  - Empty provider scorecard (`unavailable_from_provider`) with zero fabricated stats
  - SQLite hydration before external API call
  - Demo match simulator independence (2 innings, maidens, wides, no-balls, WebSocket load & reconnect replay)
- **Frontend production build (`npm run build`):** Verified cleanly.

---

## 6. Remaining Limitations

- CricketData.org's free tier enforces **100 requests/day**; once exhausted by any client sharing the key, uncached matches must wait until the provider's cooldown/daily quota resets.
- Krikbuzz Live does not bypass limits, rotate keys to evade quotas, or fabricate statistics when CricketData.org is unavailable.
