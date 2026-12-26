# SCORECARD_FIX_REPORT.md — Krikbuzz Live Scorecard Data Pipeline Fix

## 1. Root Cause Analysis

Tracing a real match (`c36c30e2-2dfe-49f2-9085-5b2deb8bee95` — Thailand vs Uzbekistan, 4th T20I) and cached real matches (`622bd9bd-3020-4f5a-a266-97a728c73dda`, `96d795f0-3ace-46bf-ba00-65298fedd4cf`) through CricketData.org → SQLite → FastAPI → React revealed **four concrete root causes**:

1. **CricketData.org Quota Exceeded + Cooldown Blind Spot (`backend/live_scores.py`)**:
   - Direct API probe returned:
     - `match_info`: `HTTP 200`, `status: "failure"`, `reason: "Blocking since hits today exceeded hits limit"`
     - `match_scorecard`: `HTTP 200`, `status: "failure"`, `reason: "Blocked for 15 minutes"`
   - `get_real_matches()` respected and persisted `__provider_cooldown__`, **but `get_real_match_scorecard()` and `get_real_match_info()` did not**:
     - They kept calling CricketData.org while blocked, extending the lockout.
     - They did **not** hydrate from SQLite `cached_scorecards` **before** calling the external API after a server restart.
     - They returned `None` on rate-limit/empty/error responses, which `main.py` turned into HTTP `404`, losing the real reason (`rate_limited` vs `unavailable_from_provider` vs `error`).
   - Meanwhile `get_real_match_info()` fell back to the cached match list, which is why **match info and result were visible while batting/bowling figures appeared missing**.

2. **Incomplete Scorecard Normalization & Missing Totals/Extras (`backend/live_scores.py`)**:
   - Existing cached real scorecards stored real batting and bowling rows, but had `extras: {}` and `totals: {}`.
   - Alternate provider field names (`player`/`batsman` as string or dict, `runs`/`r`, `balls`/`b`, `fours`/`4s`, `sixes`/`6s`, `strikeRate`/`sr`, `economy`/`eco`) were not normalized, and `is_not_out` was missing.

3. **Frontend Silently Swallowed Scorecard Errors (`frontend/src/pages/Match.jsx`)**:
   - `matchApi.scorecard(id).catch(() => null)` hid all errors (`404`/`429`/`500`/network) and always showed generic `"No batting figures available yet."` / `"Detailed scorecard is not available yet for this match."` with no cooldown explanation and no Retry button.
   - Summary and Scorecard views were missing `Extras` breakdown, `Total` row, `Wd`/`NB` bowling columns, `not out` highlighting, cached badge, and state reset when switching matches.

4. **Demo Simulator Scorecard Gaps (`backend/simulator.py`, `backend/main.py`, `frontend/src/components/Scorecard.jsx`)**:
   - `build_match_state()` only returned the current innings and omitted bowler `maidens`, `wides`, `no_balls`, `extras_breakdown`, and `totals`.
   - `Scorecard.jsx` did not support switching between Innings 1 and Innings 2 or displaying `M`, `Wd`, `NB`, `Extras` breakdown, and `Total`.

---

## 2. Files Modified

- `backend/live_scores.py`:
  - Added `_extract_player_name`, `_to_int`, `_to_float`, `_normalize_inning`, and `_enrich_cached_scorecard`.
  - Updated `get_real_match_info()` to hydrate the persisted match list cache first and respect/set the persisted cooldown circuit breaker.
  - Updated `get_real_match_scorecard()` to:
    1. Hydrate from SQLite `cached_scorecards` **before** calling CricketData.org.
    2. Respect and set the persisted cooldown circuit breaker on HTTP `429` or `blocked`/`rate limit`/`hits limit`/`exceeded` provider reasons.
    3. Return structured `scorecard_status` (`"available"`, `"rate_limited"`, `"unavailable_from_provider"`, `"error"`), `message`, `is_cached`, `cooldown_remaining_seconds`, and `updated_at_ist` without fabricating any data.
- `backend/simulator.py`:
  - Extracted `_compute_innings_scorecard()` tracking batter `runs`, `balls`, `fours`, `sixes`, `sr`, `dismissal`, `is_not_out` and bowler `overs`, `maidens`, `runs`/`runs_conceded`, `wickets`, `wides`, `no_balls`, `econ`, plus `extras` breakdown (`b`, `lb`, `w`, `nb`, `p`, `total`) and `totals`.
  - Updated `build_match_state()` to expose `innings_scorecards` (all innings with stored deliveries) and `extras_breakdown`.
- `backend/main.py`:
  - Updated `GET /api/matches/{match_id}/scorecard` to return all innings (`innings_scorecards`) and structured `scorecard_status` for both `demo` and real matches.
- `frontend/src/pages/Match.jsx`:
  - Captured and displayed real scorecard status/errors with a **Retry Scorecard** button.
  - Reset `scorecard`, `scorecardError`, `aiHistory`, and `question` on match ID change.
  - Upgraded **Top Performers (Bat)** and **Top Performers (Bowl)** in Summary with `not out*`, `4s`, `6s`, `SR`, `O`, `M`, `Econ`, and quick **Full Scorecard** link.
  - Upgraded **Full Scorecard** tab with `Cached` badge, separate innings tabs, `Extras` breakdown + `Total` row, and `O`/`M`/`R`/`W`/`Wd`/`NB`/`Econ` bowling table.
- `frontend/src/components/Scorecard.jsx`:
  - Added multi-innings selector (`Inn 1`, `Inn 2`), `M`, `Wd`, `NB` bowling columns, `Extras` breakdown (`b`, `lb`, `w`, `nb`), and `Total` row.
- `tests/test_scorecard_pipeline.py`:
  - Added 5 unit tests covering normalization/derived totals, rate-limit cooldown, empty provider scorecard, SQLite hydration before external call, and demo multi-innings `maidens`/`wides`/`no_balls` tracking.

---

## 3. API Endpoints Used

- **Provider (Backend-Only, `CRICAPI_KEY` never exposed to frontend):**
  - `GET https://api.cricapi.com/v1/currentMatches`
  - `GET https://api.cricapi.com/v1/matches`
  - `GET https://api.cricapi.com/v1/match_info`
  - `GET https://api.cricapi.com/v1/match_scorecard`
- **Application Endpoints:**
  - `GET /api/matches/{match_id}`
  - `GET /api/matches/{match_id}/scorecard`
  - `GET /api/matches/{match_id}/balls?since=<seq>`
  - `POST /api/matches/{match_id}/ask`

---

## 4. Verification Summary

- **Automated Backend Tests:** `pytest ../tests -v`
  - Existing suite: `17/17` passed.
  - New scorecard pipeline suite (`test_scorecard_pipeline.py`): `5/5` passed.
  - **Total: `22/22` passed.**
- **Frontend Production Build:** Verified with `npm run build` (`vite build`).
- **Live Backend Probes (`http://127.0.0.1:8000`):** Verified `demo`, both cached 2-innings real matches (`96d795f0-...`, `622bd9bd-...`), and uncached rate-limited match (`c36c30e2-...`).

---

## 5. Remaining External Limitations

- **CricketData.org Free Tier Quota:** Daily hit limit is 100 requests/day; once exhausted, CricketData.org blocks requests (`"Blocked for 15 minutes"`). Uncached matches that were not fetched prior to quota exhaustion cannot return player figures until the daily quota/cooldown resets.
- **No Fabricated Stats:** Krikbuzz Live never generates fake batting, bowling, or commentary figures for real matches when the provider is rate-limited or returns empty data.
- **Ball-by-Ball Commentary:** CricketData.org free tier does not supply live ball-by-ball commentary; the Commentary tab continues to state this transparently.
