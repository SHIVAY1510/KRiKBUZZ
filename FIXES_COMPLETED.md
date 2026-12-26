# Fixes Completed

1. **Authoritative Cricket Scoring Engine (`backend/simulator.py`, `backend/main.py`):**
   - Added `build_match_state(db, match)` as the single source of truth for team runs, extras, wickets, legal balls, overs (`13.6` / `14.0` notation), CRR, RRR, striker, non-striker, bowler, and last six deliveries.
   - Added `bye` and `leg-bye` support (legal deliveries, excluded from batter runs & bowler `runs_conceded`); excluded `run out` from bowler wickets.
   - Cleared old cycle `Ball` rows when a demo match resets while keeping `last_seq` strictly increasing (fixed the `2447 deliveries at 13.5 overs` bug) and broadcast `match_reset` + G2 `innings_summary`.
2. **WebSocket Replay Race Elimination (`backend/main.py`, `backend/websocket.py`):**
   - Subscribes the WebSocket `asyncio.Queue` *before* querying SQLite for `seq > since`, then drains buffered live events with `seq` deduplication.
3. **Rate-Limit & Caching Resilience (`backend/live_scores.py`, `backend/models.py`):**
   - Added `CachedScorecard` SQLite persistence for both match lists (`__matches_list__`) and completed official scorecards (24h TTL).
   - Added SQLite-persisted cooldown circuit breaker (`__provider_cooldown__`), single-flight `asyncio.Lock`, 15-min match-list TTL, and 30s refresh cooldown.
4. **Leaderboard Accuracy & Real Users (`backend/main.py`, `frontend/src/pages/LeaderboardPage.jsx`):**
   - Removed stale `demo` prediction row from SQLite; excluded `demo` predictions from global leaderboard when `ENABLE_DEMO_SIMULATOR=false`.
   - Included real users with pending predictions (`0` pts, excluded from accuracy formula) with tie-breakers: points → exact → accuracy → total → user ID.
5. **Frontend UX & Bonus Features:**
   - Wired live `demo` match to Home strip, 3D floating hero scoreboard, and `Live Matches` tab.
   - Added Smart Exact-Match Search (`matchSearch.js`), 5-tab Match Centre (`Summary`, `Scorecard`, `Commentary`, `Statistics`, `Match Info`), `Series` & `Teams` directories, `Predictions` & `Leaderboard` pages, **Voice Ask the Match**, and **PWA offline shell** (`manifest.json`, `sw.js`).
