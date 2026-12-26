import asyncio
import json
import logging
import time
import xml.etree.ElementTree as ET
from datetime import datetime, timedelta, timezone
from email.utils import parsedate_to_datetime
from typing import Any, Dict, List, Optional, Tuple

import httpx

from config import settings
from database import SessionLocal
from models import CachedScorecard

logger = logging.getLogger("krikbuzz.real_matches")

_RSS_URL = "https://static.cricinfo.com/rss/livescores.xml"
_SPORTSCORE_MATCHES_URL = "https://sportscore.com/api/widget/matches/"
_SPORTSCORE_MATCH_URL = "https://sportscore.com/api/widget/match/"
_CRICAPI_CURRENT_URL = "https://api.cricapi.com/v1/currentMatches"
_CRICAPI_ALL_URL = "https://api.cricapi.com/v1/matches"
_CRICAPI_INFO_URL = "https://api.cricapi.com/v1/match_info"
_CRICAPI_SCORECARD_URL = "https://api.cricapi.com/v1/match_scorecard"
_CACHE_TTL = 900.0  # 15 minutes for match lists to protect free 100 hits/day quota
_SCORECARD_COMPLETED_TTL = 86400.0  # 24 hours for completed official scorecards
_REFRESH_COOLDOWN = 30.0  # prevent rapid manual refreshes triggering provider lockouts
_DEFAULT_COOLDOWN_SECONDS = 900.0
_IST = timezone(timedelta(hours=5, minutes=30))

_cache: Dict[str, Any] = {"ts": 0.0, "data": None}
_cache_lock: Optional[asyncio.Lock] = None
_inflight_locks: Dict[str, asyncio.Lock] = {}
_provider_cooldown_until: float = 0.0  # wall-clock epoch seconds (persisted in SQLite)
_info_cache: Dict[str, Tuple[float, dict]] = {}
_scorecard_cache: Dict[str, Tuple[float, dict]] = {}
_MATCH_LIST_DB_KEY = "__matches_list__"
_COOLDOWN_DB_KEY = "__provider_cooldown__"

_api_stats: Dict[str, int] = {
    "requests_sent": 0,
    "cache_hits": 0,
    "dedup_hits": 0,
    "rate_limit_hits": 0,
}


def get_api_stats() -> dict:
    cooldown_until = _get_persisted_cooldown_until()
    rem = max(0, int(cooldown_until - time.time())) if cooldown_until > 0 else 0
    return {
        **_api_stats,
        "cooldown_remaining_seconds": rem,
    }


def _get_endpoint_lock(key: str) -> asyncio.Lock:
    lock = _inflight_locks.get(key)
    if lock is None:
        lock = asyncio.Lock()
        _inflight_locks[key] = lock
    return lock


def _parse_retry_after(header_value: Optional[str], default: float = _DEFAULT_COOLDOWN_SECONDS) -> float:
    if not header_value:
        return default
    raw = str(header_value).strip()
    try:
        secs = float(raw)
        return max(60.0, min(3600.0, secs))
    except ValueError:
        pass
    try:
        dt = parsedate_to_datetime(raw)
        if dt.tzinfo is None:
            dt = dt.replace(tzinfo=timezone.utc)
        delta = (dt - datetime.now(timezone.utc)).total_seconds()
        return max(60.0, min(3600.0, delta))
    except (TypeError, ValueError):
        return default


def _is_rate_limit_reason(reason: str) -> bool:
    low = (reason or "").lower()
    return any(k in low for k in ("blocked", "rate limit", "hits limit", "exceeded"))


def _get_persisted_cooldown_until() -> float:
    global _provider_cooldown_until
    now_epoch = time.time()
    if _provider_cooldown_until > 0:
        return _provider_cooldown_until
    row = _load_db_payload(_COOLDOWN_DB_KEY)
    if row and isinstance(row.get("until_epoch"), (int, float)):
        _provider_cooldown_until = float(row["until_epoch"])
    return _provider_cooldown_until if _provider_cooldown_until > now_epoch else 0.0


def _set_persisted_cooldown(seconds: float = 900.0) -> float:
    global _provider_cooldown_until
    until = time.time() + seconds
    _provider_cooldown_until = until
    _save_db_payload(
        _COOLDOWN_DB_KEY,
        {
            "until_epoch": until,
            "updated_at_ist": _format_ist(datetime.now(timezone.utc)),
        },
    )
    logger.warning("Provider cooldown activated for %ds (until epoch %.0f)", int(seconds), until)
    return until


def _get_cache_lock() -> asyncio.Lock:
    global _cache_lock
    if _cache_lock is None:
        _cache_lock = asyncio.Lock()
    return _cache_lock


def _parse_gmt_datetime(raw: Optional[str]) -> Optional[datetime]:
    if not raw or not isinstance(raw, str):
        return None
    cleaned = raw.strip().replace("Z", "+00:00")
    try:
        dt = datetime.fromisoformat(cleaned)
        if dt.tzinfo is None:
            dt = dt.replace(tzinfo=timezone.utc)
        return dt.astimezone(timezone.utc)
    except ValueError:
        return None


def _format_ist(dt: Optional[datetime], fallback_date: str = "") -> str:
    if not dt:
        return fallback_date or "TBD"
    return dt.astimezone(_IST).strftime("%d %b %Y, %I:%M %p IST")


def _format_inning_label(raw: str, idx: int) -> str:
    text = str(raw or f"Innings {idx + 1}").strip()
    if "," in text and "Inning" in text:
        # e.g. "Real Challengers Bengaluru,Jharkhand Vanguard Inning 1" -> keep clean suffix
        parts = text.split("Inning", 1)
        teams_part = parts[0].strip().strip(",")
        inn_suffix = f"Inning{parts[1]}"
        team_list = [t.strip() for t in teams_part.split(",") if t.strip()]
        if team_list:
            text = f"{team_list[-1]} {inn_suffix}"
    # Title-case all-lowercase team names (e.g. "uzbekistan Inning 1")
    words = text.split(" ")
    if words and words[0].islower():
        text = " ".join(w.capitalize() if w.islower() else w for w in words)
    return text


def _classify_match(item: dict, now_utc: datetime) -> str:
    status_text = (item.get("status") or "").lower()
    match_started = bool(item.get("matchStarted"))
    match_ended = bool(item.get("matchEnded"))
    dt_gmt = _parse_gmt_datetime(item.get("dateTimeGMT"))
    has_scores = bool(item.get("score") or [])

    completed_markers = ("won by", "match tied", "no result", "match drawn", "abandoned", "result")
    if match_ended or any(m in status_text for m in completed_markers):
        return "recent"

    # Trust actual recorded scores over stale provider matchStarted=false flag
    if has_scores:
        return "live"

    if not match_started:
        return "upcoming"

    if status_text.startswith("match starts at") and dt_gmt and dt_gmt > now_utc:
        return "upcoming"

    # Guard against stale "Match starts at <past date>" entries with no score
    if status_text.startswith("match starts at") and not has_scores:
        if dt_gmt and (now_utc - dt_gmt) > timedelta(days=2):
            return "recent"

    return "live"


def _normalize_cricapi_match(item: dict, now_utc: datetime) -> dict:
    raw_scores = item.get("score") or []
    score_objs = []
    score_lines = []
    last_overs = ""
    target = None

    for idx, s in enumerate(raw_scores):
        if not isinstance(s, dict):
            continue
        inning = _format_inning_label(s.get("inning"), idx)
        r = int(s.get("r") or 0)
        w = int(s.get("w") or 0)
        o = s.get("o")
        o_str = str(o) if o is not None else "0"
        last_overs = o_str
        score_objs.append({"inning": inning, "r": r, "w": w, "o": o})
        score_lines.append(f"{inning}: {r}/{w} ({o_str} ov)")
        if idx == 0 and len(raw_scores) > 1:
            target = r + 1

    team_info = []
    for ti in item.get("teamInfo") or []:
        if not isinstance(ti, dict):
            continue
        team_info.append(
            {
                "name": ti.get("name") or "",
                "short": ti.get("shortname") or "",
                "img": ti.get("img") or "",
            }
        )

    dt_gmt = _parse_gmt_datetime(item.get("dateTimeGMT"))
    category = _classify_match(item, now_utc)

    return {
        "id": str(item.get("id") or ""),
        "name": str(item.get("name") or "Cricket Match"),
        "teams": list(item.get("teams") or []),
        "team_info": team_info,
        "match_type": str(item.get("matchType") or "").lower(),
        "venue": str(item.get("venue") or ""),
        "date": str(item.get("date") or ""),
        "date_time_gmt": dt_gmt.isoformat() if dt_gmt else None,
        "date_time_ist": _format_ist(dt_gmt, str(item.get("date") or "")),
        "status": str(item.get("status") or ""),
        "category": category,
        "score": score_objs,
        "score_lines": score_lines,
        "overs": last_overs,
        "target": target,
        "source": "cricapi",
        "url": "",
    }


async def _get_json_with_retry(
    url: str, params: dict, max_retries: int = 2
) -> Tuple[int, dict, Optional[str]]:
    last_exc: Optional[Exception] = None
    for attempt in range(max_retries + 1):
        try:
            _api_stats["requests_sent"] += 1
            async with httpx.AsyncClient(timeout=8.0) as client:
                resp = await client.get(url, params=params)
                if resp.status_code == 429:
                    _api_stats["rate_limit_hits"] += 1
                    retry_after = resp.headers.get("Retry-After")
                    return 429, {"status": "failure", "reason": "Provider rate limit reached."}, retry_after
                if resp.status_code >= 500 and attempt < max_retries:
                    await asyncio.sleep(0.5 * (2 ** attempt))
                    continue
                if not resp.is_success:
                    # httpx's own error message includes the URL, which carries the API key
                    raise RuntimeError(f"CricketData request failed: HTTP {resp.status_code}")
                return resp.status_code, resp.json(), None
        except (httpx.TimeoutException, httpx.ConnectError) as exc:
            last_exc = exc
            if attempt < max_retries:
                await asyncio.sleep(0.5 * (2 ** attempt))
                continue
    raise RuntimeError(f"CricketData request failed after retries: {type(last_exc).__name__}")


async def _cricapi_request(url: str, params: dict) -> Tuple[int, dict]:
    """Centralized provider request gate that enforces persisted cooldown and Retry-After."""
    cooldown_until = _get_persisted_cooldown_until()
    if time.time() < cooldown_until:
        rem = max(1, int(cooldown_until - time.time()))
        return 429, {
            "status": "failure",
            "reason": f"Rate-limit cooldown active ({rem}s remaining).",
            "cooldown_remaining_seconds": rem,
        }

    status_code, payload, retry_after = await _get_json_with_retry(url, params)
    reason = str(payload.get("reason") or "")
    if status_code == 429 or _is_rate_limit_reason(reason):
        _api_stats["rate_limit_hits"] += 1 if status_code != 429 else 0
        secs = _parse_retry_after(retry_after, _DEFAULT_COOLDOWN_SECONDS)
        _set_persisted_cooldown(secs)
        payload = dict(payload)
        payload["cooldown_remaining_seconds"] = int(secs)
        return 429, payload
    return status_code, payload


async def _fetch_from_cricapi() -> dict:
    api_key = settings.cricapi_key
    now_utc = datetime.now(timezone.utc)

    status_cur, payload_cur = await _cricapi_request(
        _CRICAPI_CURRENT_URL, {"apikey": api_key, "offset": 0}
    )
    # Fail fast if first endpoint is rate-limited — never burn a second call into a lockout
    if status_cur == 429:
        raise RuntimeError(str(payload_cur.get("reason") or "Provider rate limit reached."))

    status_all, payload_all = await _cricapi_request(
        _CRICAPI_ALL_URL, {"apikey": api_key, "offset": 0}
    )
    if status_all == 429 and payload_cur.get("status") != "success":
        raise RuntimeError(str(payload_all.get("reason") or "Provider rate limit reached."))

    logger.info(
        "cricapi fetched: key_configured=%s current_http=%s current_status=%s all_http=%s all_status=%s",
        True,
        status_cur,
        payload_cur.get("status"),
        status_all,
        payload_all.get("status"),
    )

    if payload_cur.get("status") != "success" and payload_all.get("status") != "success":
        reason = payload_cur.get("reason") or payload_all.get("reason") or "Provider returned an error."
        raise RuntimeError(str(reason))

    # Deduplicate by match ID; prefer currentMatches because it includes richer scorecards
    merged: Dict[str, dict] = {}
    for item in payload_all.get("data") or []:
        mid = str(item.get("id") or "")
        if mid:
            merged[mid] = item
    for item in payload_cur.get("data") or []:
        mid = str(item.get("id") or "")
        if mid:
            merged[mid] = item

    live: List[dict] = []
    upcoming: List[dict] = []
    recent: List[dict] = []

    for item in merged.values():
        norm = _normalize_cricapi_match(item, now_utc)
        if norm["category"] == "live":
            live.append(norm)
        elif norm["category"] == "upcoming":
            upcoming.append(norm)
        else:
            recent.append(norm)

    upcoming.sort(key=lambda m: m.get("date_time_gmt") or "9999")
    recent.sort(key=lambda m: m.get("date_time_gmt") or "", reverse=True)

    logger.info(
        "cricapi categorized: total=%d live=%d upcoming=%d recent=%d",
        len(merged),
        len(live),
        len(upcoming),
        len(recent),
    )

    return {
        "source": "cricapi",
        "fetched_at_epoch": time.time(),
        "updated_at": now_utc.isoformat(),
        "updated_at_ist": _format_ist(now_utc),
        "live": live,
        "upcoming": upcoming,
        "recent": recent,
        "matches": live + upcoming + recent,
        "error": None,
        "message": "" if merged else "CricketData.org returned 0 matches.",
    }


def _normalize_sportscore_match(item: dict) -> dict:
    home = str(item.get("home") or "Team 1").strip()
    away = str(item.get("away") or "Team 2").strip()
    competition = str(item.get("competition") or "").strip()
    raw_status = str(item.get("status") or "").lower()
    result_text = str(item.get("result_text") or item.get("status_text") or "").strip()
    url_path = str(item.get("url") or "").strip()
    slug = url_path.rstrip("/").split("/")[-1] if url_path else f"{item.get('home_slug') or home}-{item.get('away_slug') or away}"
    match_id = str(item.get("id") or f"ss-{slug}")

    if raw_status in ("live", "inprogress", "in_progress", "1st_innings", "2nd_innings"):
        category = "live"
    elif raw_status in ("finished", "ended", "ft", "closed", "cancelled", "abandoned"):
        category = "recent"
    else:
        category = "upcoming"

    score_objs = []
    score_lines = []
    last_overs = ""
    target = None

    for team_name, inn_key in ((home, "home_innings"), (away, "away_innings")):
        for idx, inn in enumerate(item.get(inn_key) or []):
            if not isinstance(inn, dict):
                continue
            r = _to_int(inn.get("runs"))
            w = _to_int(inn.get("wickets"))
            o_str = str(inn.get("overs") or "0")
            last_overs = o_str
            label = f"{team_name} Inning {idx + 1}"
            score_objs.append({"inning": label, "r": r, "w": w, "o": o_str})
            score_lines.append(f"{label}: {r}/{w} ({o_str} ov)")

    if not score_lines:
        hs = str(item.get("home_score_text") or item.get("home_score") or "").strip()
        aws = str(item.get("away_score_text") or item.get("away_score") or "").strip()
        if hs:
            score_lines.append(f"{home}: {hs}")
        if aws:
            score_lines.append(f"{away}: {aws}")

    if len(score_objs) >= 2:
        target = score_objs[0]["r"] + 1

    dt_gmt = _parse_gmt_datetime(item.get("time"))
    match_type = "t20" if "t20" in competition.lower() else "odi" if "odi" in competition.lower() else "test" if "test" in competition.lower() else "t20"
    title = f"{home} vs {away}" + (f", {competition}" if competition else "")

    return {
        "id": match_id,
        "slug": slug,
        "name": title,
        "teams": [home, away],
        "team_info": [
            {"name": home, "short": item.get("home_slug", home)[:3].upper(), "img": item.get("home_logo") or ""},
            {"name": away, "short": item.get("away_slug", away)[:3].upper(), "img": item.get("away_logo") or ""},
        ],
        "match_type": match_type,
        "venue": str(item.get("country") or competition or ""),
        "date": str(item.get("time") or "")[:10],
        "date_time_gmt": dt_gmt.isoformat() if dt_gmt else None,
        "date_time_ist": _format_ist(dt_gmt),
        "status": result_text or raw_status.title() or "Scheduled",
        "category": category,
        "score": score_objs,
        "score_lines": score_lines,
        "overs": last_overs,
        "target": target,
        "source": "sportscore",
        "url": f"https://sportscore.com{url_path}" if url_path.startswith("/") else url_path,
    }


async def _fetch_from_sportscore() -> dict:
    api_key = settings.sportscore_api_key
    now_utc = datetime.now(timezone.utc)
    headers = {"Accept": "application/json"}
    if api_key and not api_key.startswith("your_"):
        headers["X-API-Key"] = api_key

    async with httpx.AsyncClient(timeout=10.0) as client:
        resp = await client.get(
            _SPORTSCORE_MATCHES_URL,
            params={"sport": "cricket", "limit": 50},
            headers=headers,
        )
        if resp.status_code == 429:
            secs = _parse_retry_after(resp.headers.get("Retry-After"), _DEFAULT_COOLDOWN_SECONDS)
            _set_persisted_cooldown(secs)
            raise RuntimeError("SportScore rate limit reached.")
        resp.raise_for_status()
        payload = resp.json()

    raw_matches = payload.get("matches") or []
    live: List[dict] = []
    upcoming: List[dict] = []
    recent: List[dict] = []

    for item in raw_matches:
        if not isinstance(item, dict):
            continue
        norm = _normalize_sportscore_match(item)
        if norm["category"] == "live":
            live.append(norm)
        elif norm["category"] == "upcoming":
            upcoming.append(norm)
        else:
            recent.append(norm)

    upcoming.sort(key=lambda m: m.get("date_time_gmt") or "9999")
    recent.sort(key=lambda m: m.get("date_time_gmt") or "", reverse=True)

    return {
        "source": "sportscore",
        "fetched_at_epoch": time.time(),
        "updated_at": now_utc.isoformat(),
        "updated_at_ist": _format_ist(now_utc),
        "live": live,
        "upcoming": upcoming,
        "recent": recent,
        "matches": live + upcoming + recent,
        "error": None,
        "message": "" if raw_matches else "SportScore returned 0 cricket matches.",
    }


async def _fetch_from_espncricinfo_rss() -> dict:
    now_utc = datetime.now(timezone.utc)
    async with httpx.AsyncClient(timeout=8.0) as client:
        resp = await client.get(_RSS_URL)
        resp.raise_for_status()
        xml_text = resp.text

    root = ET.fromstring(xml_text)
    live: List[dict] = []
    for item in root.findall("./channel/item"):
        title = (item.findtext("title") or "").strip()
        desc = (item.findtext("description") or "").strip()
        link = (item.findtext("link") or "").strip()
        guid = (item.findtext("guid") or link or title).strip()
        if not title or "no match in progress" in title.lower():
            continue
        live.append(
            {
                "id": guid,
                "name": title,
                "teams": [],
                "team_info": [],
                "match_type": "live",
                "venue": "",
                "date": "",
                "date_time_gmt": None,
                "date_time_ist": _format_ist(now_utc),
                "status": desc or title,
                "category": "live",
                "score": [],
                "score_lines": [title],
                "overs": "",
                "target": None,
                "source": "espncricinfo_rss",
                "url": link,
            }
        )

    return {
        "source": "espncricinfo_rss",
        "updated_at": now_utc.isoformat(),
        "updated_at_ist": _format_ist(now_utc),
        "live": live,
        "upcoming": [],
        "recent": [],
        "matches": live,
        "error": None,
        "message": "" if live else "No real match is currently in progress on the ESPNcricinfo live RSS feed.",
    }


def _load_db_payload(key: str) -> Optional[dict]:
    db = SessionLocal()
    try:
        row = db.query(CachedScorecard).filter(CachedScorecard.match_id == key).first()
        if row and row.payload_json:
            data = json.loads(row.payload_json)
            data["is_cached"] = True
            return data
    except Exception as exc:
        logger.warning("db cache read failed for %s: %s", key, exc)
    finally:
        db.close()
    return None


def _save_db_payload(key: str, data: dict) -> None:
    db = SessionLocal()
    try:
        row = db.query(CachedScorecard).filter(CachedScorecard.match_id == key).first()
        serialized = json.dumps(data)
        if row:
            row.payload_json = serialized
            row.updated_at_ist = data.get("updated_at_ist", "")
        else:
            db.add(
                CachedScorecard(
                    match_id=key,
                    payload_json=serialized,
                    updated_at_ist=data.get("updated_at_ist", ""),
                )
            )
        db.commit()
    except Exception as exc:
        logger.warning("db cache save failed for %s: %s", key, exc)
    finally:
        db.close()


async def get_real_matches(force_refresh: bool = False) -> dict:
    global _provider_cooldown_until
    now_mono = time.monotonic()

    # Hydrate in-memory cache from SQLite on cold start using true persisted age
    if _cache["data"] is None:
        persisted = _load_db_payload(_MATCH_LIST_DB_KEY)
        if persisted is not None:
            _cache["data"] = persisted
            fetched_at = persisted.get("fetched_at_epoch")
            if isinstance(fetched_at, (int, float)):
                elapsed = max(0.0, time.time() - float(fetched_at))
                _cache["ts"] = now_mono - min(elapsed, _CACHE_TTL + 1.0)
            else:
                _cache["ts"] = now_mono - _CACHE_TTL + 300.0

    age = now_mono - _cache["ts"]
    if _cache["data"] is not None:
        if not force_refresh and age < _CACHE_TTL:
            _api_stats["cache_hits"] += 1
            return _cache["data"]
        if force_refresh and age < _REFRESH_COOLDOWN:
            _api_stats["cache_hits"] += 1
            return _cache["data"]

    async with _get_cache_lock():
        now_mono = time.monotonic()
        age = now_mono - _cache["ts"]
        if _cache["data"] is not None:
            if not force_refresh and age < _CACHE_TTL:
                return _cache["data"]
            if force_refresh and age < _REFRESH_COOLDOWN:
                return _cache["data"]

        # Circuit breaker: respect persisted cooldown across restarts (never bypassed by force_refresh)
        now_epoch = time.time()
        cooldown_until = _get_persisted_cooldown_until()
        if now_epoch < cooldown_until:
            remaining_sec = max(1, int(cooldown_until - now_epoch))
            remaining_min = max(1, (remaining_sec + 59) // 60)
            friendly = (
                f"CricketData.org is in a rate-limit cooldown (~{remaining_min} min remaining). "
                "Automatic requests are paused so the cooldown can clear."
            )
            if _cache["data"] is not None:
                stale = dict(_cache["data"])
                stale["error"] = friendly
                stale["is_stale"] = True
                stale["cooldown_remaining_seconds"] = remaining_sec
                return stale
            now_utc = datetime.now(timezone.utc)
            return {
                "source": "unavailable",
                "updated_at": now_utc.isoformat(),
                "updated_at_ist": _format_ist(now_utc),
                "live": [],
                "upcoming": [],
                "recent": [],
                "matches": [],
                "error": friendly,
                "message": friendly,
                "cooldown_remaining_seconds": remaining_sec,
            }

        ss_configured = bool(settings.sportscore_api_key and not settings.sportscore_api_key.startswith("your_"))
        key_configured = bool(settings.cricapi_key and not settings.cricapi_key.startswith("your_"))
        try:
            if ss_configured:
                data = await _fetch_from_sportscore()
                _save_db_payload(_MATCH_LIST_DB_KEY, data)
            elif key_configured:
                data = await _fetch_from_cricapi()
                _save_db_payload(_MATCH_LIST_DB_KEY, data)
            else:
                logger.info("No cricket API key configured; falling back to ESPNcricinfo RSS")
                data = await _fetch_from_espncricinfo_rss()
        except Exception as exc:
            msg = str(exc)
            logger.warning("Real matches fetch failed: %s", msg)
            if "blocked" in msg.lower() or "rate limit" in msg.lower():
                _set_persisted_cooldown(900.0)
                friendly = (
                    "CricketData.org temporarily paused requests (15-minute cooldown). "
                    "Automatic retries are paused so the limit can reset cleanly."
                )
            else:
                friendly = "Cricket data is temporarily unavailable. Please try again."

            if _cache["data"] is not None:
                stale = dict(_cache["data"])
                stale["error"] = friendly
                stale["is_stale"] = True
                return stale

            now_utc = datetime.now(timezone.utc)
            return {
                "source": "unavailable",
                "updated_at": now_utc.isoformat(),
                "updated_at_ist": _format_ist(now_utc),
                "live": [],
                "upcoming": [],
                "recent": [],
                "matches": [],
                "error": friendly,
                "message": friendly,
            }

        _cache["ts"] = time.monotonic()
        _cache["data"] = data
        return data


async def get_live_scores(force_refresh: bool = False) -> dict:
    """Backward-compatible wrapper returning unified live/upcoming/recent payload."""
    return await get_real_matches(force_refresh=force_refresh)


def _extract_player_name(val: Any) -> str:
    if isinstance(val, dict):
        return str(val.get("name") or val.get("fullName") or "Unknown").strip()
    if isinstance(val, str) and val.strip():
        return val.strip()
    return "Unknown"


def _to_int(val: Any, default: int = 0) -> int:
    try:
        return int(float(val))
    except (TypeError, ValueError):
        return default


def _to_float(val: Any, default: float = 0.0) -> float:
    try:
        return float(val)
    except (TypeError, ValueError):
        return default


def _normalize_inning(inn: dict, idx: int) -> dict:
    batting_rows = []
    bat_runs_sum = 0
    for bt in inn.get("batting") or []:
        if not isinstance(bt, dict):
            continue
        name = _extract_player_name(bt.get("batsman") or bt.get("player") or bt.get("name"))
        dismissal = str(
            bt.get("dismissal-text")
            or bt.get("dismissal_text")
            or bt.get("dismissal")
            or ("not out" if bt.get("not_out") is not False else "out")
        ).strip()
        bowler_name = _extract_player_name(bt.get("bowler")) if bt.get("bowler") else ""
        if bowler_name == "Unknown":
            bowler_name = ""
        runs = _to_int(bt.get("r") if "r" in bt else bt.get("runs"))
        balls = _to_int(bt.get("b") if "b" in bt else bt.get("balls"))
        fours = _to_int(bt.get("4s") if "4s" in bt else bt.get("fours"))
        sixes = _to_int(bt.get("6s") if "6s" in bt else bt.get("sixes"))
        sr = _to_float(bt.get("sr") if "sr" in bt else bt.get("strikeRate"))
        if sr == 0.0 and balls > 0 and runs > 0:
            sr = round((runs / balls) * 100, 1)
        bat_runs_sum += runs
        batting_rows.append(
            {
                "name": name,
                "dismissal": dismissal or "not out",
                "is_not_out": "not out" in dismissal.lower() or dismissal == "",
                "bowler": bowler_name,
                "runs": runs,
                "balls": balls,
                "fours": fours,
                "sixes": sixes,
                "sr": round(sr, 2),
            }
        )

    bowling_rows = []
    bowl_wides_sum = 0
    bowl_nb_sum = 0
    for bw in inn.get("bowling") or []:
        if not isinstance(bw, dict):
            continue
        name = _extract_player_name(bw.get("bowler") or bw.get("player") or bw.get("name"))
        overs_str = str(bw.get("o") if "o" in bw else bw.get("overs") or "0").strip()
        maidens = _to_int(bw.get("m") if "m" in bw else bw.get("maidens"))
        runs = _to_int(bw.get("r") if "r" in bw else bw.get("runs"))
        wickets = _to_int(bw.get("w") if "w" in bw else bw.get("wickets"))
        no_balls = _to_int(bw.get("nb") if "nb" in bw else bw.get("no_balls"))
        wides = _to_int(bw.get("wd") if "wd" in bw else bw.get("wides"))
        econ = _to_float(bw.get("eco") if "eco" in bw else bw.get("economy") or bw.get("econ"))
        if econ == 0.0 and runs > 0:
            try:
                parts = overs_str.split(".")
                legal = int(parts[0]) * 6 + (int(parts[1]) if len(parts) > 1 else 0)
                if legal > 0:
                    econ = round((runs / legal) * 6, 2)
            except ValueError:
                pass
        bowl_wides_sum += wides
        bowl_nb_sum += no_balls
        bowling_rows.append(
            {
                "name": name,
                "overs": overs_str,
                "maidens": maidens,
                "runs": runs,
                "wickets": wickets,
                "no_balls": no_balls,
                "wides": wides,
                "econ": round(econ, 2),
            }
        )

    raw_extras = inn.get("extras") if isinstance(inn.get("extras"), dict) else {}
    extras_total = _to_int(raw_extras.get("t") if "t" in raw_extras else raw_extras.get("total"))
    extras_obj = {
        "b": _to_int(raw_extras.get("b") if "b" in raw_extras else raw_extras.get("byes")),
        "lb": _to_int(raw_extras.get("lb") if "lb" in raw_extras else raw_extras.get("leg_byes")),
        "w": _to_int(raw_extras.get("w") if "w" in raw_extras else raw_extras.get("wides"), bowl_wides_sum),
        "nb": _to_int(raw_extras.get("nb") if "nb" in raw_extras else raw_extras.get("no_balls"), bowl_nb_sum),
        "p": _to_int(raw_extras.get("p") if "p" in raw_extras else raw_extras.get("penalty")),
        "total": extras_total,
    }
    if extras_obj["total"] == 0:
        extras_obj["total"] = (
            extras_obj["b"] + extras_obj["lb"] + extras_obj["w"] + extras_obj["nb"] + extras_obj["p"]
        )

    raw_totals = inn.get("totals") if isinstance(inn.get("totals"), dict) else {}
    total_runs = _to_int(raw_totals.get("R") if "R" in raw_totals else raw_totals.get("runs"))
    if total_runs == 0 and (bat_runs_sum > 0 or extras_obj["total"] > 0):
        total_runs = bat_runs_sum + extras_obj["total"]
    total_wickets = _to_int(raw_totals.get("W") if "W" in raw_totals else raw_totals.get("wickets"))
    if total_wickets == 0 and batting_rows:
        total_wickets = sum(1 for b in batting_rows if not b["is_not_out"])
    totals_obj = {
        "runs": total_runs,
        "wickets": total_wickets,
        "overs": str(raw_totals.get("O") if "O" in raw_totals else raw_totals.get("overs") or ""),
        "run_rate": _to_float(raw_totals.get("RR") if "RR" in raw_totals else raw_totals.get("run_rate")),
    }

    return {
        "inning": inn.get("inning") or f"Innings {idx + 1}",
        "batting": batting_rows,
        "bowling": bowling_rows,
        "extras": extras_obj,
        "totals": totals_obj,
        "fall_of_wickets": inn.get("fallOfWickets") or inn.get("fall_of_wickets") or [],
        "partnerships": inn.get("partnerships") or [],
    }


def _enrich_cached_scorecard(data: dict) -> dict:
    """Backfill normalized extras/totals/is_not_out on legacy cached scorecard rows."""
    enriched = dict(data)
    sc = enriched.get("scorecard") or []
    normalized_sc = []
    for idx, inn in enumerate(sc):
        if isinstance(inn, dict):
            normalized_sc.append(_normalize_inning(inn, idx))
    enriched["scorecard"] = normalized_sc
    has_data = any((i.get("batting") or i.get("bowling")) for i in normalized_sc)
    enriched.setdefault("scorecard_status", "available" if has_data else "unavailable_from_provider")
    return enriched


async def get_real_match_info(match_id: str) -> Optional[dict]:
    now_mono = time.monotonic()
    cached = _info_cache.get(match_id)
    if cached and (now_mono - cached[0]) < _CACHE_TTL:
        _api_stats["cache_hits"] += 1
        return cached[1]

    # Check list cache (memory or SQLite) first to save API quota
    if _cache["data"] is None:
        persisted = _load_db_payload(_MATCH_LIST_DB_KEY)
        if persisted is not None:
            _cache["data"] = persisted
            fetched_at = persisted.get("fetched_at_epoch")
            if isinstance(fetched_at, (int, float)):
                elapsed = max(0.0, time.time() - float(fetched_at))
                _cache["ts"] = now_mono - min(elapsed, _CACHE_TTL + 1.0)
            else:
                _cache["ts"] = now_mono - _CACHE_TTL + 300.0
    if _cache["data"] is not None:
        for m in _cache["data"].get("matches") or []:
            if m.get("id") == match_id:
                _api_stats["cache_hits"] += 1
                return m

    if not settings.cricapi_key or settings.cricapi_key.startswith("your_"):
        return None

    lock = _get_endpoint_lock(f"info:{match_id}")
    async with lock:
        cached = _info_cache.get(match_id)
        if cached and (time.monotonic() - cached[0]) < _CACHE_TTL:
            _api_stats["dedup_hits"] += 1
            return cached[1]

        if time.time() < _get_persisted_cooldown_until():
            return None

        try:
            http_status, payload = await _cricapi_request(
                _CRICAPI_INFO_URL, {"apikey": settings.cricapi_key, "id": match_id}
            )
            if http_status == 429 or payload.get("status") != "success" or not payload.get("data"):
                return None
            raw = payload["data"]
            norm = _normalize_cricapi_match(raw, datetime.now(timezone.utc))
            norm["toss_winner"] = raw.get("tossWinner") or ""
            norm["toss_choice"] = raw.get("tossChoice") or ""
            norm["match_winner"] = raw.get("matchWinner") or ""
            norm["bbb_enabled"] = bool(raw.get("bbbEnabled"))
            norm["fantasy_enabled"] = bool(raw.get("fantasyEnabled"))
            _info_cache[match_id] = (time.monotonic(), norm)
            return norm
        except Exception as exc:
            logger.warning("match_info fetch failed for %s: %s", match_id, exc)
            return None


async def _get_sportscore_scorecard(match_id: str, match_meta: dict) -> dict:
    """Fetch and normalize full batting/bowling scorecard from SportScore /api/widget/match/."""
    slug = str(match_meta.get("slug") or "").strip()
    if not slug and match_id.startswith("ss-"):
        slug = match_id[3:]
    if not slug:
        return {
            "id": match_id,
            "name": match_meta.get("name") or "",
            "status": match_meta.get("status") or "",
            "scorecard": [],
            "scorecard_status": "unavailable_from_provider",
            "message": "SportScore match identifier is unavailable for this match.",
            "source": "sportscore",
            "is_cached": False,
        }

    now_mono = time.monotonic()
    cached = _scorecard_cache.get(match_id)
    if cached:
        ttl = _SCORECARD_COMPLETED_TTL if match_meta.get("category") == "recent" else 120.0
        if (now_mono - cached[0]) < ttl:
            _api_stats["cache_hits"] += 1
            return cached[1]

    lock = _get_endpoint_lock(f"scorecard:{match_id}")
    async with lock:
        cached = _scorecard_cache.get(match_id)
        if cached:
            ttl = _SCORECARD_COMPLETED_TTL if match_meta.get("category") == "recent" else 120.0
            if (time.monotonic() - cached[0]) < ttl:
                _api_stats["dedup_hits"] += 1
                return cached[1]

        headers = {"Accept": "application/json"}
        api_key = settings.sportscore_api_key
        if api_key and not api_key.startswith("your_"):
            headers["X-API-Key"] = api_key

        try:
            async with httpx.AsyncClient(timeout=10.0) as client:
                resp = await client.get(
                    _SPORTSCORE_MATCH_URL,
                    params={"sport": "cricket", "slug": slug},
                    headers=headers,
                )
                if resp.status_code == 429:
                    secs = _parse_retry_after(resp.headers.get("Retry-After"), _DEFAULT_COOLDOWN_SECONDS)
                    _set_persisted_cooldown(secs)
                    return {
                        "id": match_id,
                        "name": match_meta.get("name") or "",
                        "status": match_meta.get("status") or "",
                        "scorecard": [],
                        "scorecard_status": "rate_limited",
                        "cooldown_remaining_seconds": int(secs),
                        "message": "SportScore rate limit reached temporarily. Please retry shortly.",
                        "source": "sportscore",
                        "is_cached": False,
                    }
                resp.raise_for_status()
                raw_match = (resp.json() or {}).get("match") or {}
        except Exception as exc:
            logger.warning("sportscore match detail failed for %s: %s", match_id, exc)
            db_cached = _load_db_payload(match_id)
            if db_cached and db_cached.get("scorecard"):
                out = _enrich_cached_scorecard(db_cached)
                out["is_cached"] = True
                out["is_stale"] = True
                return out
            return {
                "id": match_id,
                "name": match_meta.get("name") or "",
                "status": match_meta.get("status") or "",
                "scorecard": [],
                "scorecard_status": "error",
                "message": "Unable to reach SportScore for the scorecard right now. Please retry.",
                "source": "sportscore",
                "is_cached": False,
            }

        sc_obj = raw_match.get("scorecard") if isinstance(raw_match.get("scorecard"), dict) else {}
        raw_innings = sc_obj.get("innings") if isinstance(sc_obj.get("innings"), list) else []
        home_team = str(raw_match.get("home") or (match_meta.get("teams") or ["Team 1"])[0])
        away_team = str(raw_match.get("away") or (match_meta.get("teams") or ["Team 1", "Team 2"])[-1])
        innings_list = []

        for idx, inn in enumerate(raw_innings):
            if not isinstance(inn, dict):
                continue
            inn_num = _to_int(inn.get("inning"), idx + 1)
            team_guess = home_team if inn_num % 2 == 1 else away_team
            batting_rows = []
            for bt in inn.get("batting") or []:
                if not isinstance(bt, dict):
                    continue
                dismissal = str(bt.get("dismissal") or ("not out" if bt.get("out") is False else "out")).strip()
                runs = _to_int(bt.get("runs"))
                balls = _to_int(bt.get("balls"))
                sr = _to_float(bt.get("sr"))
                if sr == 0.0 and balls > 0 and runs > 0:
                    sr = round((runs / balls) * 100, 1)
                batting_rows.append(
                    {
                        "name": str(bt.get("name") or "Unknown").strip(),
                        "dismissal": dismissal,
                        "is_not_out": (bt.get("out") is False) or ("not out" in dismissal.lower()),
                        "bowler": "",
                        "runs": runs,
                        "balls": balls,
                        "fours": _to_int(bt.get("fours")),
                        "sixes": _to_int(bt.get("sixes")),
                        "sr": round(sr, 2),
                    }
                )
            bowling_rows = []
            for bw in inn.get("bowling") or []:
                if not isinstance(bw, dict):
                    continue
                bowling_rows.append(
                    {
                        "name": str(bw.get("name") or "Unknown").strip(),
                        "overs": str(bw.get("overs") or "0"),
                        "maidens": _to_int(bw.get("maidens")),
                        "runs": _to_int(bw.get("runs")),
                        "wickets": _to_int(bw.get("wickets")),
                        "no_balls": _to_int(bw.get("no_balls") or bw.get("nb")),
                        "wides": _to_int(bw.get("wides") or bw.get("wd")),
                        "econ": round(_to_float(bw.get("econ")), 2),
                    }
                )
            if not batting_rows and not bowling_rows:
                continue
            extras_total = _to_int(inn.get("extras"))
            total_runs = _to_int(inn.get("batting_runs"), sum(b["runs"] for b in batting_rows) + extras_total)
            total_balls = _to_int(inn.get("batting_balls"), sum(b["balls"] for b in batting_rows))
            total_wickets = sum(1 for b in batting_rows if not b["is_not_out"])
            overs_str = format_overs_safe(total_balls)
            innings_list.append(
                {
                    "inning": f"{team_guess} Inning {((inn_num - 1) // 2) + 1}",
                    "batting": batting_rows,
                    "bowling": bowling_rows,
                    "extras": {"b": 0, "lb": 0, "w": 0, "nb": 0, "p": 0, "total": extras_total},
                    "totals": {
                        "runs": total_runs,
                        "wickets": total_wickets,
                        "overs": overs_str,
                        "run_rate": round((total_runs / total_balls) * 6, 2) if total_balls > 0 else 0.0,
                    },
                    "fall_of_wickets": [],
                    "partnerships": [],
                }
            )

        has_data = bool(innings_list)
        now_utc = datetime.now(timezone.utc)
        result = {
            "id": match_id,
            "name": match_meta.get("name") or f"{home_team} vs {away_team}",
            "status": str(raw_match.get("result_text") or raw_match.get("status_text") or match_meta.get("status") or ""),
            "venue": str(raw_match.get("country") or raw_match.get("competition") or ""),
            "toss_winner": "",
            "toss_choice": "",
            "match_winner": str(raw_match.get("winner") or ""),
            "scorecard": innings_list,
            "scorecard_status": "available" if has_data else "unavailable_from_provider",
            "message": "" if has_data else "Player-by-player batting and bowling figures are not published yet for this match.",
            "source": "sportscore",
            "is_cached": False,
            "is_stale": False,
            "fetched_at_epoch": time.time(),
            "updated_at_ist": _format_ist(now_utc),
        }
        _scorecard_cache[match_id] = (time.monotonic(), result)
        if has_data:
            _save_db_payload(match_id, result)
        return result


def format_overs_safe(balls: int) -> str:
    return f"{balls // 6}.{balls % 6}" if balls > 0 else ""


async def get_real_match_scorecard(match_id: str) -> Optional[dict]:
    now_mono = time.monotonic()
    cached = _scorecard_cache.get(match_id)
    if cached:
        ttl = _SCORECARD_COMPLETED_TTL if cached[1].get("match_winner") else _CACHE_TTL
        if (now_mono - cached[0]) < ttl:
            _api_stats["cache_hits"] += 1
            return cached[1]

    # Hydrate from SQLite BEFORE calling CricketData.org to protect quota across restarts
    db_cached = _load_db_payload(match_id)
    stale_fallback: Optional[dict] = None
    if db_cached and db_cached.get("scorecard"):
        enriched = _enrich_cached_scorecard(db_cached)
        enriched["is_cached"] = True
        is_completed = bool(enriched.get("match_winner"))
        fetched_at = enriched.get("fetched_at_epoch")
        ttl = _SCORECARD_COMPLETED_TTL if is_completed else _CACHE_TTL
        if not isinstance(fetched_at, (int, float)) or (time.time() - float(fetched_at)) < ttl:
            _scorecard_cache[match_id] = (now_mono, enriched)
            _api_stats["cache_hits"] += 1
            return enriched
        stale_fallback = enriched

    def _with_stale_notice(status_code: str, msg: str, cooldown_sec: int = 0) -> dict:
        if stale_fallback:
            out = dict(stale_fallback)
            out["is_stale"] = True
            out["refresh_status"] = status_code
            out["message"] = msg
            if cooldown_sec:
                out["cooldown_remaining_seconds"] = cooldown_sec
            return out
        res = {
            "id": match_id,
            "scorecard": [],
            "scorecard_status": status_code,
            "message": msg,
            "source": "cricapi",
            "is_cached": False,
        }
        if cooldown_sec:
            res["cooldown_remaining_seconds"] = cooldown_sec
        return res

    if not settings.cricapi_key or settings.cricapi_key.startswith("your_"):
        return _with_stale_notice(
            "unavailable_from_provider",
            "Cricket data provider key is not configured on the backend.",
        )

    # Short-circuit upcoming matches & SportScore summary-only matches (avoids wasting CricketData.org hits)
    if _cache["data"] is None:
        persisted_list = _load_db_payload(_MATCH_LIST_DB_KEY)
        if persisted_list is not None:
            _cache["data"] = persisted_list
    if _cache["data"] is not None:
        for m in _cache["data"].get("matches") or []:
            if m.get("id") == match_id and m.get("category") == "upcoming":
                when = m.get("date_time_ist") or "TBD"
                return {
                    "id": match_id,
                    "name": m.get("name") or "",
                    "status": m.get("status") or "Match not started",
                    "scorecard": [],
                    "scorecard_status": "not_started",
                    "message": f"This match has not started yet (scheduled for {when}). Batting and bowling figures will appear once play begins.",
                    "source": m.get("source") or "sportscore",
                    "is_cached": False,
                }
            if m.get("id") == match_id and m.get("source") == "sportscore":
                return await _get_sportscore_scorecard(match_id, m)

    lock = _get_endpoint_lock(f"scorecard:{match_id}")
    async with lock:
        now_mono = time.monotonic()
        cached = _scorecard_cache.get(match_id)
        if cached:
            ttl = _SCORECARD_COMPLETED_TTL if cached[1].get("match_winner") else _CACHE_TTL
            if (now_mono - cached[0]) < ttl:
                _api_stats["dedup_hits"] += 1
                return cached[1]

        # Respect persisted cooldown circuit breaker — never hammer a blocked provider
        now_epoch = time.time()
        cooldown_until = _get_persisted_cooldown_until()
        if now_epoch < cooldown_until:
            remaining_sec = max(1, int(cooldown_until - now_epoch))
            remaining_min = max(1, (remaining_sec + 59) // 60)
            return _with_stale_notice(
                "rate_limited",
                (
                    f"CricketData.org rate limit / daily quota reached (~{remaining_min} min cooldown remaining). "
                    "Detailed scorecard cannot be refreshed until the cooldown clears."
                ),
                remaining_sec,
            )

        try:
            http_status, payload = await _cricapi_request(
                _CRICAPI_SCORECARD_URL, {"apikey": settings.cricapi_key, "id": match_id}
            )
            if http_status == 429:
                rem = int(payload.get("cooldown_remaining_seconds") or _DEFAULT_COOLDOWN_SECONDS)
                rem_min = max(1, (rem + 59) // 60)
                return _with_stale_notice(
                    "rate_limited",
                    (
                        f"CricketData.org temporarily paused requests (~{rem_min} min cooldown remaining). "
                        "Detailed scorecard will refresh once the limit resets."
                    ),
                    rem,
                )
            if payload.get("status") != "success":
                return _with_stale_notice(
                    "unavailable_from_provider",
                    "Detailed scorecard is not available from CricketData.org for this match.",
                )

            raw = payload.get("data") or {}
            innings_list = [
                _normalize_inning(inn, idx)
                for idx, inn in enumerate(raw.get("scorecard") or [])
                if isinstance(inn, dict)
            ]
            has_data = any((i.get("batting") or i.get("bowling")) for i in innings_list)
            now_utc = datetime.now(timezone.utc)
            result = {
                "id": str(raw.get("id") or match_id),
                "name": str(raw.get("name") or ""),
                "status": str(raw.get("status") or ""),
                "venue": str(raw.get("venue") or ""),
                "toss_winner": raw.get("tossWinner") or "",
                "toss_choice": raw.get("tossChoice") or "",
                "match_winner": raw.get("matchWinner") or "",
                "scorecard": innings_list,
                "scorecard_status": "available" if has_data else "unavailable_from_provider",
                "message": "" if has_data else "CricketData.org did not return batting or bowling figures for this match.",
                "source": "cricapi",
                "is_cached": False,
                "is_stale": False,
                "fetched_at_epoch": time.time(),
                "updated_at_ist": _format_ist(now_utc),
            }
            _scorecard_cache[match_id] = (time.monotonic(), result)
            if has_data:
                _save_db_payload(match_id, result)
            return result
        except Exception as exc:
            logger.warning("match_scorecard fetch failed for %s: %s", match_id, exc)
            return _with_stale_notice(
                "error",
                "Unable to reach CricketData.org for the scorecard right now. Please retry.",
            )
