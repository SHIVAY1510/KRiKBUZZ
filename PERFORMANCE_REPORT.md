# PERFORMANCE_REPORT.md — KRiKBUZZ LIVE

## 1. Frontend Bundle & Lazy Loading
Verified via `npm run build` (`vite v6.4.6`, `3120 modules transformed`):
- `dist/index.html`: `1.00 kB` (gzip `0.54 kB`)
- `dist/assets/index-*.css`: `62.81 kB` (gzip `10.75 kB`)
- `dist/assets/AIOrbScene-*.js`: `1.68 kB` (gzip `0.73 kB`) — lazy-loaded
- `dist/assets/StadiumScene-*.js`: `7.69 kB` (gzip `2.14 kB`) — lazy-loaded
- `dist/assets/index-*.js`: `962.93 kB` (gzip `288.27 kB`)

*(Note: main JS bundle exceeds 500 kB due to Recharts / Framer Motion / Lucide bundling; route-level `React.lazy` splitting is a recommended next optimization.)*

## 2. External Cricket API Request Optimization
- **Primary Provider Switch:** Integrated **SportScore API** (~10,000 requests/day) ahead of CricketData.org (100 hits/day free tier).
- **In-Flight Deduplication (Frontend):** `dedupGet()` in `frontend/src/services/api.js` shares a single promise for concurrent identical GET requests (eliminates React `<StrictMode>` double-fetch bursts).
- **Single-Flight Deduplication (Backend):** Per-match `asyncio.Lock` (`_get_endpoint_lock`) deduplicates simultaneous requests; verified `5` concurrent scorecard requests trigger exactly **`1`** outbound provider call.
- **Persistent Caching (SQLite `cached_scorecards`):**
  - Match lists: `15 min` TTL (`fetched_at_epoch` preserved across restarts).
  - Completed scorecards: `24 hr` TTL.
  - Live SportScore scorecards: `2 min` TTL.
  - Stale cached scorecards remain visible during provider outages or HTTP 429 cooldowns.
- **Short-Circuits:** Upcoming matches return `scorecard_status: "not_started"` with `0` external API calls; real matches skip unnecessary `/balls` calls on initial load.
- **Rate-Limit Circuit Breaker:** Parses `Retry-After` (seconds or HTTP-date, clamped `60s–3600s`) and persists cooldown in SQLite across server restarts.

## 3. Real-Time WebSocket Performance
- Verified in `tests/test_websocket_load.py` with **50 simultaneous WebSocket clients**:
  - Delivery fan-out latency: **`< 1.0s`** for all 50 clients.
  - Subscribe-before-replay with `seq` deduplication prevents missed or duplicated balls on reconnect.
  - AI commentary generation runs asynchronously (`asyncio.create_task`) and never blocks delivery broadcasts.

## 4. Scaling Bottlenecks at 100,000 Concurrent Fans
- **First bottleneck:** SQLite single-writer contention and the single-process in-memory WebSocket hub.
- **Recommended upgrade:** Pooled **PostgreSQL** for writes/leaderboards + **Redis Pub/Sub** across horizontally scaled FastAPI workers.
