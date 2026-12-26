import { Suspense, lazy, useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { motion } from 'framer-motion';
import {
  Play,
  Compass,
  ArrowRight,
  RefreshCw,
  Clock,
  CheckCircle2,
  AlertCircle,
  MapPin,
  Search,
} from 'lucide-react';
import { matchApi } from '../services/api';
import { filterAndRankMatches } from '../utils/matchSearch';
import WebGLGuard from '../components/three/WebGLGuard';
import Leaderboard from '../components/Leaderboard';

const StadiumScene = lazy(() => import('../components/three/StadiumScene'));

const TABS = [
  { id: 'live', label: 'Live Matches' },
  { id: 'upcoming', label: 'Upcoming' },
  { id: 'recent', label: 'Recent Results' },
];

const FORMATS = ['all', 't20', 'odi', 'test'];

function StadiumFallback() {
  return (
    <div className="relative h-full w-full overflow-hidden">
      <img
        src={`${import.meta.env.BASE_URL}stadium-hero.jpg`}
        alt=""
        aria-hidden="true"
        className="h-full w-full object-cover object-center opacity-55"
      />
      <div className="absolute inset-0 bg-gradient-to-t from-[#050811] via-[#050811]/60 to-[#050811]/30" />
    </div>
  );
}

function extractSeriesName(match) {
  const parts = (match.name || '').split(',');
  if (parts.length >= 3) return parts.slice(2).join(',').trim();
  return match.match_type ? `${match.match_type.toUpperCase()} Matches` : 'Other Matches';
}

function RealMatchCard({ match, badgeLabel, badgeClass }) {
  return (
    <article className="glass-panel rounded-2xl p-4 sm:p-5 hover:border-[#19D879]/50 transition-colors flex flex-col justify-between gap-3">
      <div>
        <div className="flex flex-wrap items-center justify-between gap-2 mb-2.5">
          <span className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[10px] font-black uppercase tracking-wider ${badgeClass}`}>
            {badgeLabel}
          </span>
          <span className="font-mono-num text-[10px] font-semibold uppercase text-[#94A3B8]">
            {match.match_type || 'Match'}
          </span>
        </div>

        <Link to={`/match/${match.id}`} className="group block">
          <h3 className="font-heading text-sm sm:text-base font-bold text-[#F8FAFC] leading-snug group-hover:text-[#19D879] transition-colors">
            {match.name}
          </h3>
        </Link>

        {match.team_info?.length > 0 && (
          <div className="mt-2.5 flex flex-wrap items-center gap-3">
            {match.team_info.slice(0, 2).map((ti, idx) => (
              <div key={`${match.id}-ti-${idx}`} className="flex items-center gap-2 text-xs text-slate-200">
                {ti.img && (
                  <img
                    src={ti.img}
                    alt=""
                    aria-hidden="true"
                    loading="lazy"
                    className="h-5 w-5 rounded-full object-cover border border-white/20 bg-slate-800"
                    onError={(e) => { e.currentTarget.style.display = 'none'; }}
                  />
                )}
                <span className="font-semibold">{ti.short || ti.name}</span>
              </div>
            ))}
          </div>
        )}

        {match.score_lines?.length > 0 && (
          <div className="mt-2.5 space-y-1">
            {match.score_lines.map((line, i) => (
              <p
                key={`${match.id}-s-${i}`}
                className="font-mono-num rounded-lg bg-[#050811]/75 border border-white/10 px-3 py-1.5 text-xs font-bold text-[#19D879]"
              >
                {line}
              </p>
            ))}
          </div>
        )}
      </div>

      <div className="space-y-2 border-t border-white/10 pt-2.5 text-xs">
        <p className="font-medium text-[#38BDF8] truncate">{match.status || 'Status pending'}</p>
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-[#94A3B8]">
          {match.date_time_ist && <span>{match.date_time_ist}</span>}
          {match.venue && (
            <span className="inline-flex items-center gap-1 truncate max-w-full">
              <MapPin className="h-3 w-3 shrink-0" aria-hidden="true" />
              <span className="truncate">{match.venue}</span>
            </span>
          )}
        </div>

        {/* Cricbuzz-style direct quick links per match card */}
        <div className="flex flex-wrap items-center gap-3 pt-1 text-[11px] font-semibold">
          <Link to={`/match/${match.id}?tab=summary`} className="text-[#19D879] hover:underline">
            Live Score
          </Link>
          <span className="text-white/20">|</span>
          <Link to={`/match/${match.id}?tab=scorecard`} className="text-slate-300 hover:text-[#19D879] hover:underline">
            Scorecard
          </Link>
          <span className="text-white/20">|</span>
          <Link to={`/match/${match.id}?tab=stats`} className="text-slate-300 hover:text-[#38BDF8] hover:underline">
            Stats
          </Link>
          <span className="text-white/20">|</span>
          <Link to={`/match/${match.id}?tab=info`} className="text-slate-300 hover:text-[#FACC15] hover:underline">
            Info
          </Link>
        </div>
      </div>
    </article>
  );
}

export default function Home() {
  const location = useLocation();
  const [tab, setTab] = useState('recent');
  const [format, setFormat] = useState('all');
  const [search, setSearch] = useState('');
  const [liveMatches, setLiveMatches] = useState([]);
  const [demoMatch, setDemoMatch] = useState(null);
  const [upcomingMatches, setUpcomingMatches] = useState([]);
  const [recentMatches, setRecentMatches] = useState([]);
  const [leaderboard, setLeaderboard] = useState([]);
  const [meta, setMeta] = useState({ source: '', updatedAt: '', error: null, isStale: false, cooldownSec: 0 });
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  // Sync navbar hash links (#live, #upcoming, #recent)
  useEffect(() => {
    const h = location.hash.replace('#', '');
    if (h === 'live' || h === 'upcoming' || h === 'recent') {
      setTab(h);
      document.getElementById('matches-explorer')?.scrollIntoView({ behavior: 'smooth' });
    }
  }, [location.hash]);

  const loadAll = useCallback(async (forceRefresh = false) => {
    if (forceRefresh) setRefreshing(true);
    else setLoading(true);
    try {
      if (forceRefresh) {
        const res = await matchApi.refresh();
        setLiveMatches(res.live || []);
        setUpcomingMatches(res.upcoming || []);
        setRecentMatches(res.recent || []);
        setMeta({
          source: res.source || '',
          updatedAt: res.updated_at_ist || '',
          error: res.error || null,
          isStale: Boolean(res.is_stale),
          cooldownSec: Number(res.cooldown_remaining_seconds || 0),
        });
      } else {
        const [lRes, uRes, rRes] = await Promise.all([
          matchApi.live(),
          matchApi.upcoming(),
          matchApi.recent(),
        ]);
        const live = lRes.matches || [];
        const upcoming = uRes.matches || [];
        const recent = rRes.matches || [];
        setLiveMatches(live);
        setUpcomingMatches(upcoming);
        setRecentMatches(recent);
        setMeta({
          source: lRes.source || rRes.source || '',
          updatedAt: lRes.updated_at_ist || rRes.updated_at_ist || '',
          error: lRes.error || rRes.error || null,
          isStale: Boolean(lRes.is_stale || rRes.is_stale),
          cooldownSec: Number(lRes.cooldown_remaining_seconds || rRes.cooldown_remaining_seconds || 0),
        });
        if (!location.hash) {
          if (live.length > 0) setTab('live');
          else if (recent.length > 0) setTab('recent');
          else if (upcoming.length > 0) setTab('upcoming');
        }
      }
    } catch (err) {
      setMeta((prev) => ({
        ...prev,
        error: err.response?.data?.detail || 'Cricket data is temporarily unavailable. Please try again.',
      }));
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [location.hash]);

  useEffect(() => {
    loadAll(false);
    matchApi
      .globalLeaderboard()
      .then((res) => setLeaderboard(res.leaderboard || []))
      .catch(() => setLeaderboard([]));
    const loadDemo = () => {
      matchApi
        .list()
        .then((res) => {
          const d = (res.matches || []).find((m) => m.id === 'demo') || null;
          setDemoMatch(d);
        })
        .catch(() => {});
    };
    loadDemo();
    const interval = setInterval(loadDemo, 3000);
    return () => clearInterval(interval);
  }, [loadAll]);

  // Featured priority: 1. Real live -> 2. Always-live demo -> 3. Upcoming -> 4. Most recent completed
  const demoCard = demoMatch
    ? {
        id: demoMatch.id,
        name: demoMatch.title,
        match_type: 't20',
        category: 'live',
        status: `${demoMatch.batting_team} • CRR ${demoMatch.run_rate.toFixed(2)}${demoMatch.target ? ` • Target ${demoMatch.target}` : ''}`,
        score_lines: [`${demoMatch.batting_team}: ${demoMatch.runs}/${demoMatch.wickets} (${demoMatch.overs} ov)`],
        date_time_ist: `Innings ${demoMatch.current_innings} • Updates every 2.5s`,
        teams: [demoMatch.team1, demoMatch.team2],
      }
    : null;
  const featured = liveMatches[0] || demoCard || upcomingMatches[0] || recentMatches[0] || null;
  const featuredLabel = demoCard && featured?.id === 'demo'
    ? 'LIVE DEMO'
    : featured?.category === 'live'
    ? 'REAL LIVE'
    : featured?.category === 'upcoming'
    ? 'UPCOMING'
    : 'COMPLETED';

  const activeList = useMemo(() => {
    const combinedLive = demoCard ? [demoCard, ...liveMatches] : liveMatches;
    const base = search.trim()
      ? [...combinedLive, ...upcomingMatches, ...recentMatches]
      : tab === 'live'
      ? combinedLive
      : tab === 'upcoming'
      ? upcomingMatches
      : recentMatches;
    return filterAndRankMatches(base, search, format);
  }, [tab, demoCard, liveMatches, upcomingMatches, recentMatches, format, search]);

  const groupedActive = useMemo(() => {
    const groups = new Map();
    for (const m of activeList) {
      const sName = extractSeriesName(m);
      if (!groups.has(sName)) groups.set(sName, []);
      groups.get(sName).push(m);
    }
    return Array.from(groups.entries());
  }, [activeList]);

  const stripMatches = useMemo(
    () => [demoCard, ...liveMatches, ...upcomingMatches, ...recentMatches].filter(Boolean).slice(0, 10),
    [demoCard, liveMatches, upcomingMatches, recentMatches]
  );

  return (
    <div className="bg-[#050811]">
      {/* Cricbuzz-style Horizontal Quick Match Strip */}
      {stripMatches.length > 0 && (
        <div className="border-b border-white/10 bg-[#0B1220]/90">
          <div className="mx-auto flex max-w-7xl gap-2.5 overflow-x-auto px-4 py-2.5 sm:px-6 pro-scroll">
            {stripMatches.map((m) => (
              <Link
                key={m.id}
                to={`/match/${m.id}`}
                className="shrink-0 w-64 rounded-xl border border-white/10 bg-[#050811]/85 px-3 py-2 hover:border-[#19D879]/50 transition-colors"
              >
                <div className="flex items-center justify-between gap-2 text-[10px] font-bold uppercase">
                  <span className={m.category === 'live' ? 'text-rose-400' : m.category === 'upcoming' ? 'text-[#38BDF8]' : 'text-[#19D879]'}>
                    {m.category === 'live' ? '● LIVE' : m.category === 'upcoming' ? 'UPCOMING' : 'RESULT'}
                  </span>
                  <span className="text-[#94A3B8]">{m.match_type || 'Match'}</span>
                </div>
                <p className="mt-1 truncate text-xs font-bold text-[#F8FAFC]">
                  {m.teams?.length >= 2 ? `${m.teams[0]} vs ${m.teams[1]}` : m.name}
                </p>
                <p className="mt-0.5 truncate font-mono-num text-[11px] text-[#94A3B8]">
                  {m.score_lines?.[0] || m.status}
                </p>
              </Link>
            ))}
          </div>
        </div>
      )}

      {/* Full-Width Cinematic 3D Stadium Hero with REAL Featured Match */}
      <section className="relative min-h-[500px] py-10 sm:py-12 w-full overflow-hidden border-b border-white/10">
        <div className="absolute inset-0">
          <WebGLGuard fallback={<StadiumFallback />}>
            <Suspense fallback={<StadiumFallback />}>
              <StadiumScene ballScale={1.15} ballPosition={[0.25, 1.9, 2.7]} />
            </Suspense>
          </WebGLGuard>
        </div>

        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 bg-gradient-to-r from-[#050811]/82 via-[#050811]/25 to-[#050811]/35"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 bg-gradient-to-t from-[#050811] via-transparent to-[#050811]/30"
        />

        <div className="relative z-10 mx-auto flex h-full max-w-7xl flex-col justify-center px-4 sm:px-6">
          <div className="grid grid-cols-1 gap-8 lg:grid-cols-12 lg:items-center">
            <motion.div
              initial={{ opacity: 0, y: 18 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.5 }}
              className="lg:col-span-7"
            >
              <h1 className="font-heading text-4xl sm:text-6xl font-black tracking-tight text-[#F8FAFC] leading-[1.04]">
                KRiK<span className="text-[#19D879] glow-green">BUZZ</span> LIVE
                <span className="mt-1 block text-xl sm:text-3xl font-bold text-[#38BDF8]">
                  Official Match Data &amp; Scorecards
                </span>
              </h1>
              <p className="mt-3 max-w-lg text-sm sm:text-base text-slate-300 leading-relaxed">
                Real live matches, upcoming schedules, full batting &amp; bowling scorecards, fan predictions, and grounded AI insights powered by CricketData.org.
              </p>

              <div className="mt-6 flex flex-wrap gap-3">
                <Link
                  to="/match/demo"
                  className="inline-flex h-12 items-center gap-2 rounded-xl bg-[#19D879] px-6 text-sm font-black uppercase tracking-wider text-[#050811] hover:bg-[#3ee893] transition-all shadow-xl shadow-[#19D879]/30"
                >
                  <Play className="h-4 w-4 fill-current" aria-hidden="true" />
                  Watch Live Match
                </Link>
                {featured && (
                  <Link
                    to={`/match/${featured.id}`}
                    className="inline-flex h-12 items-center gap-2 rounded-xl border border-white/25 bg-[#0B1220]/70 backdrop-blur-md px-5 text-sm font-bold uppercase tracking-wider text-[#F8FAFC] hover:border-[#38BDF8]/60 hover:text-[#38BDF8] transition-all"
                  >
                    Scorecard
                  </Link>
                )}
                <a
                  href="#matches-explorer"
                  className="inline-flex h-12 items-center gap-2 rounded-xl border border-white/25 bg-[#0B1220]/70 backdrop-blur-md px-6 text-sm font-bold uppercase tracking-wider text-[#F8FAFC] hover:border-[#38BDF8]/60 hover:text-[#38BDF8] transition-all"
                >
                  <Compass className="h-4 w-4" aria-hidden="true" />
                  Explore Matches
                </a>
              </div>
            </motion.div>

            {/* Floating 3D Featured REAL Match Card */}
            <motion.div
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.6, delay: 0.08 }}
              className="lg:col-span-5 perspective-stage"
            >
              {loading ? (
                <div className="glass-panel h-48 animate-pulse rounded-3xl" />
              ) : featured ? (
                <div className="glass-panel floating-3d rounded-3xl p-5 sm:p-6">
                  <div className="flex items-center justify-between gap-2 pb-3 border-b border-white/10">
                    <span
                      className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[10px] font-black uppercase ${
                        featured.category === 'live'
                          ? 'bg-rose-500/20 border-rose-500/40 text-rose-300'
                          : featured.category === 'upcoming'
                          ? 'bg-[#38BDF8]/20 border-[#38BDF8]/40 text-[#38BDF8]'
                          : 'bg-[#19D879]/20 border-[#19D879]/40 text-[#19D879]'
                      }`}
                    >
                      {featuredLabel}
                    </span>
                    <span className="font-mono-num text-[10px] uppercase text-[#94A3B8]">
                      {featured.match_type || 'Match'}
                    </span>
                  </div>

                  <h2 className="mt-3 font-heading text-base font-bold text-[#F8FAFC] leading-snug">
                    {featured.name}
                  </h2>

                  {featured.score_lines?.length > 0 && (
                    <div className="mt-3 space-y-1.5">
                      {featured.score_lines.map((line, i) => (
                        <p key={i} className="font-mono-num text-sm font-bold text-[#19D879]">
                          {line}
                        </p>
                      ))}
                    </div>
                  )}

                  <p className="mt-2.5 text-xs text-slate-300">{featured.status}</p>
                  {featured.date_time_ist && (
                    <p className="mt-1 text-[11px] text-[#94A3B8]">{featured.date_time_ist}</p>
                  )}

                  <Link
                    to={`/match/${featured.id}`}
                    className="mt-4 inline-flex h-10 w-full items-center justify-center gap-2 rounded-xl bg-white/10 border border-white/15 text-xs font-bold uppercase tracking-wider text-white hover:bg-[#19D879] hover:text-[#050811] hover:border-[#19D879] transition-colors"
                  >
                    Open Scorecard <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                  </Link>
                </div>
              ) : (
                <div className="glass-panel rounded-3xl p-6 text-center text-sm text-[#94A3B8]">
                  No matches returned from CricketData.org right now.
                </div>
              )}
            </motion.div>
          </div>
        </div>
      </section>

      {/* Real Matches Explorer with Search, Format Filter & Refresh */}
      <main id="matches-explorer" className="mx-auto max-w-7xl px-4 py-8 sm:px-6 space-y-5 scroll-mt-16">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/10 pb-4">
          <div>
            <h2 className="font-heading text-xl font-bold text-[#F8FAFC]">All Cricket Matches</h2>
            <p className="text-xs text-[#94A3B8] mt-0.5">
              Provider:{' '}
              {meta.source === 'sportscore' ? (
                <a
                  href="https://sportscore.com"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-[#38BDF8] hover:underline"
                >
                  Powered by SportScore
                </a>
              ) : meta.source === 'cricapi' ? (
                'CricketData.org'
              ) : (
                meta.source || 'Loading...'
              )}
              {meta.updatedAt ? ` • Updated ${meta.updatedAt}` : ''}
            </p>
          </div>

          <button
            type="button"
            onClick={() => loadAll(true)}
            disabled={refreshing || loading}
            className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-white/15 bg-[#0B1220] px-3.5 text-xs font-semibold text-[#F8FAFC] hover:border-[#38BDF8]/50 transition-colors cursor-pointer disabled:opacity-50"
          >
            <RefreshCw className={`h-3.5 w-3.5 text-[#38BDF8] ${refreshing ? 'animate-spin' : ''}`} aria-hidden="true" />
            {refreshing ? 'Refreshing...' : 'Refresh'}
          </button>
        </div>

        {/* Controls: Tabs + Search + Format Filter */}
        <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex flex-wrap items-center gap-2" role="tablist" aria-label="Match categories">
            {TABS.map((t) => {
              const count =
                t.id === 'live'
                  ? liveMatches.length + (demoCard ? 1 : 0)
                  : t.id === 'upcoming'
                  ? upcomingMatches.length
                  : recentMatches.length;
              return (
                <button
                  key={t.id}
                  type="button"
                  role="tab"
                  aria-selected={tab === t.id}
                  onClick={() => setTab(t.id)}
                  className={`h-9 rounded-xl px-4 text-xs sm:text-sm font-bold transition-all cursor-pointer border inline-flex items-center gap-2 ${
                    tab === t.id
                      ? 'bg-[#19D879]/15 text-[#19D879] border-[#19D879]/40'
                      : 'bg-[#0B1220] text-[#94A3B8] border-white/10 hover:text-white'
                  }`}
                >
                  {t.label}
                  <span className="font-mono-num rounded bg-white/10 px-1.5 py-0.5 text-[10px]">{count}</span>
                </button>
              );
            })}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="relative flex-1 sm:w-56">
              <Search className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-[#94A3B8]" aria-hidden="true" />
              <input
                type="search"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search team or venue..."
                aria-label="Search matches"
                className="h-9 w-full rounded-xl border border-white/15 bg-[#0B1220] pl-8 pr-3 text-xs text-[#F8FAFC] placeholder:text-slate-500 focus:border-[#19D879]"
              />
            </div>

            <div className="flex items-center gap-1 rounded-xl border border-white/10 bg-[#0B1220] p-0.5">
              {FORMATS.map((f) => (
                <button
                  key={f}
                  type="button"
                  onClick={() => setFormat(f)}
                  className={`h-8 rounded-lg px-2.5 text-[11px] font-bold uppercase transition-colors cursor-pointer ${
                    format === f ? 'bg-[#182235] text-[#38BDF8]' : 'text-[#94A3B8] hover:text-white'
                  }`}
                >
                  {f}
                </button>
              ))}
            </div>
          </div>
        </div>

        {meta.error && (
          <div
            role="status"
            className={`flex flex-wrap items-center justify-between gap-3 rounded-xl border p-4 text-xs ${
              meta.isStale || meta.cooldownSec > 0
                ? 'border-amber-500/35 bg-amber-500/10 text-amber-100'
                : 'border-rose-500/40 bg-rose-500/10 text-rose-200'
            }`}
          >
            <span className="flex items-center gap-2">
              <AlertCircle
                className={`h-4 w-4 shrink-0 ${
                  meta.isStale || meta.cooldownSec > 0 ? 'text-amber-400' : 'text-rose-400'
                }`}
                aria-hidden="true"
              />
              <span>
                {meta.error}
                {meta.isStale && meta.updatedAt ? ` Showing cached matches from ${meta.updatedAt}.` : ''}
              </span>
            </span>
            {meta.cooldownSec > 0 ? (
              <span className="rounded-lg border border-amber-400/30 px-2.5 py-1 font-semibold text-amber-200">
                Paused (~{Math.max(1, Math.ceil(meta.cooldownSec / 60))}m)
              </span>
            ) : (
              <button
                type="button"
                onClick={() => loadAll(true)}
                className="rounded-lg border border-rose-400/40 px-2.5 py-1 font-semibold hover:bg-rose-500/20 cursor-pointer"
              >
                Retry
              </button>
            )}
          </div>
        )}

        {loading ? (
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
            {[1, 2, 3, 4, 5, 6].map((i) => (
              <div key={i} className="glass-panel h-44 animate-pulse rounded-2xl" />
            ))}
          </div>
        ) : activeList.length === 0 ? (
          <div className="glass-panel rounded-2xl p-8 text-center">
            {tab === 'upcoming' ? (
              <Clock className="mx-auto h-6 w-6 text-[#38BDF8] mb-2" aria-hidden="true" />
            ) : (
              <CheckCircle2 className="mx-auto h-6 w-6 text-[#19D879] mb-2" aria-hidden="true" />
            )}
            <p className="text-sm font-semibold text-[#F8FAFC]">
              {search.trim()
                ? 'No matching cricket match found.'
                : format !== 'all'
                ? 'No matches match your current filter.'
                : tab === 'live'
                ? 'No matches are currently live.'
                : tab === 'upcoming'
                ? 'No upcoming fixtures available.'
                : 'No recent match results available.'}
            </p>
          </div>
        ) : (
          <div className="space-y-6">
            {groupedActive.map(([seriesName, seriesMatches]) => (
              <div key={seriesName} className="space-y-3">
                <div className="flex items-center justify-between rounded-xl bg-[#0B1220] border border-white/10 px-4 py-2">
                  <h3 className="font-heading text-xs sm:text-sm font-bold uppercase tracking-wider text-[#F8FAFC]">
                    {seriesName}
                  </h3>
                  <span className="font-mono-num text-[11px] text-[#94A3B8]">
                    {seriesMatches.length} {seriesMatches.length === 1 ? 'match' : 'matches'}
                  </span>
                </div>
                <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
                  {seriesMatches.map((rm) => {
                    const cat = rm.category || tab;
                    const isDemo = rm.id === 'demo';
                    return (
                      <RealMatchCard
                        key={rm.id}
                        match={rm}
                        badgeLabel={isDemo ? 'LIVE DEMO' : cat === 'live' ? 'REAL LIVE' : cat === 'upcoming' ? 'UPCOMING' : 'COMPLETED'}
                        badgeClass={
                          isDemo
                            ? 'bg-[#FACC15]/20 border-[#FACC15]/45 text-[#FACC15]'
                            : cat === 'live'
                            ? 'bg-rose-500/20 border-rose-500/40 text-rose-300'
                            : cat === 'upcoming'
                            ? 'bg-[#38BDF8]/15 border-[#38BDF8]/40 text-[#38BDF8]'
                            : 'bg-[#19D879]/15 border-[#19D879]/40 text-[#19D879]'
                        }
                      />
                    );
                  })}
                </div>
              </div>
            ))}
          </div>
        )}

        {/* Real Top Predictions Leaderboard Preview */}
        <section className="pt-4">
          <div className="flex items-center justify-between mb-3">
            <h2 className="font-heading text-lg font-bold text-[#F8FAFC]">Top Predictions Leaderboard</h2>
            <Link to="/leaderboard" className="text-xs font-semibold text-[#38BDF8] hover:underline">
              Full Leaderboard
            </Link>
          </div>
          <Leaderboard entries={leaderboard.slice(0, 3)} loading={loading} />
        </section>
      </main>
    </div>
  );
}
