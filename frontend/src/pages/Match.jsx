import { Suspense, lazy, useEffect, useMemo, useState } from 'react';
import { Link, useParams, useSearchParams } from 'react-router-dom';
import {
  ArrowLeft,
  AlertCircle,
  MapPin,
  Calendar,
  Trophy,
  ClipboardList,
  Info,
  Bot,
  Send,
  BarChart3,
  MessageSquareText,
  FileText,
  RefreshCw,
} from 'lucide-react';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
} from 'recharts';
import { matchApi } from '../services/api';
import WebGLGuard from '../components/three/WebGLGuard';

const AIOrbScene = lazy(() => import('../components/three/AIOrbScene'));

const MATCH_TABS = [
  { id: 'summary', label: 'Summary', icon: FileText },
  { id: 'scorecard', label: 'Scorecard', icon: ClipboardList },
  { id: 'commentary', label: 'Commentary', icon: MessageSquareText },
  { id: 'stats', label: 'Statistics', icon: BarChart3 },
  { id: 'info', label: 'Match Info', icon: Info },
];

const REAL_QUICK_QUESTIONS = [
  'Who is the top scorer?',
  'Who has the most wickets?',
  'Who won the toss?',
  'Where is this match played?',
];

export default function Match() {
  const { id } = useParams();
  const [searchParams, setSearchParams] = useSearchParams();
  const [match, setMatch] = useState(null);
  const [scorecard, setScorecard] = useState(null);
  const [ballsNote, setBallsNote] = useState('');
  const initialTab = searchParams.get('tab');
  const [tab, setTab] = useState(
    ['summary', 'scorecard', 'commentary', 'stats', 'info'].includes(initialTab) ? initialTab : 'summary'
  );

  const selectTab = (nextTab) => {
    setTab(nextTab);
    setSearchParams({ tab: nextTab }, { replace: true });
  };
  const [activeInning, setActiveInning] = useState(0);
  const [question, setQuestion] = useState('');
  const [aiHistory, setAiHistory] = useState([]);
  const [asking, setAsking] = useState(false);
  const [loading, setLoading] = useState(true);
  const [retryingScorecard, setRetryingScorecard] = useState(false);
  const [scorecardError, setScorecardError] = useState('');
  const [error, setError] = useState('');

  const fetchScorecardOnly = async (matchId) => {
    setRetryingScorecard(true);
    setScorecardError('');
    try {
      const scRes = await matchApi.scorecard(matchId);
      // Never wipe previously fetched batting/bowling stats if retry hits cooldown/error
      setScorecard((prev) => {
        const hasPrev = (prev?.scorecard || []).length > 0;
        const hasNew = (scRes?.scorecard || []).length > 0;
        if (hasPrev && !hasNew) {
          return {
            ...prev,
            is_stale: true,
            refresh_status: scRes?.scorecard_status || 'rate_limited',
            message: scRes?.message || 'Live refresh is temporarily paused. Showing cached scorecard.',
            cooldown_remaining_seconds: scRes?.cooldown_remaining_seconds,
          };
        }
        return scRes;
      });
    } catch (err) {
      setScorecardError(err.response?.data?.detail || 'Unable to load scorecard right now.');
    } finally {
      setRetryingScorecard(false);
    }
  };

  useEffect(() => {
    let active = true;
    const load = async () => {
      setLoading(true);
      setError('');
      setScorecard(null);
      setScorecardError('');
      setAiHistory([]);
      setQuestion('');
      try {
        // Avoid redundant balls call for CricketData.org matches (saves extra backend lookup)
        const [mRes, scRes] = await Promise.all([
          matchApi.get(id),
          matchApi.scorecard(id).catch((err) => {
            if (active) setScorecardError(err.response?.data?.detail || 'Unable to load scorecard.');
            return null;
          }),
        ]);
        if (!active) return;
        setMatch(mRes.match);
        setScorecard(scRes);
        setBallsNote(
          mRes.match?.source === 'cricapi'
            ? 'Ball-by-ball commentary is not provided by CricketData.org on this subscription tier.'
            : ''
        );
        setActiveInning(0);
      } catch (err) {
        if (active) setError(err.response?.data?.detail || 'Match not found');
      } finally {
        if (active) setLoading(false);
      }
    };
    load();
    return () => {
      active = false;
    };
  }, [id]);

  const inningsList = scorecard?.scorecard || [];
  const currentInn = inningsList[activeInning] || null;
  const scStatus = scorecard?.scorecard_status || (inningsList.length > 0 ? 'available' : scorecardError ? 'error' : 'unavailable_from_provider');
  const scMessage =
    scorecardError ||
    scorecard?.message ||
    (match?.category === 'upcoming'
      ? 'This match has not started yet. Batting and bowling figures will appear once play begins.'
      : 'Detailed scorecard is not available from CricketData.org for this match.');

  const { topBatters, topBowlers } = useMemo(() => {
    const bats = [];
    const bowls = [];
    for (const inn of inningsList) {
      for (const b of inn.batting || []) bats.push(b);
      for (const bw of inn.bowling || []) bowls.push(bw);
    }
    bats.sort((a, b) => b.runs - a.runs || a.balls - b.balls);
    bowls.sort((a, b) => b.wickets - a.wickets || a.runs - b.runs);
    return { topBatters: bats.slice(0, 6), topBowlers: bowls.slice(0, 6) };
  }, [inningsList]);

  const handleAsk = async (qText) => {
    const q = qText.trim();
    if (!q || asking) return;
    setQuestion('');
    setAsking(true);
    setAiHistory((prev) => [...prev, { id: `u-${Date.now()}`, role: 'user', text: q }]);
    try {
      const res = await matchApi.ask(id, q);
      setAiHistory((prev) => [...prev, { id: `a-${Date.now()}`, role: 'ai', text: res.answer }]);
    } catch (err) {
      setAiHistory((prev) => [
        ...prev,
        { id: `e-${Date.now()}`, role: 'ai', text: err.response?.data?.detail || 'Unable to query match data.' },
      ]);
    } finally {
      setAsking(false);
    }
  };

  if (loading) {
    return (
      <main className="mx-auto max-w-6xl px-4 py-8 space-y-5">
        <div className="h-44 animate-pulse rounded-3xl glass-panel" />
        <div className="h-72 animate-pulse rounded-3xl glass-panel" />
      </main>
    );
  }

  if (error || !match) {
    return (
      <main className="mx-auto max-w-4xl px-4 py-12 space-y-4">
        <Link to="/" className="inline-flex items-center gap-1.5 text-sm font-semibold text-[#38BDF8] hover:underline">
          <ArrowLeft className="h-4 w-4" aria-hidden="true" /> Back to Matches
        </Link>
        <div role="alert" className="glass-panel flex items-center gap-3 rounded-2xl border-rose-500/40 p-6 text-rose-200">
          <AlertCircle className="h-5 w-5 shrink-0 text-rose-400" aria-hidden="true" />
          <span>{error || 'Match not found'}</span>
        </div>
      </main>
    );
  }

  return (
    <main className="mx-auto max-w-6xl px-4 py-6 sm:px-6 space-y-5">
      <Link to="/" className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#38BDF8] hover:underline">
        <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" /> Back to All Matches
      </Link>

      {/* Match Header */}
      <section className="glass-panel rounded-3xl p-5 sm:p-7">
        <div className="flex flex-wrap items-center justify-between gap-2 pb-4 border-b border-white/10">
          <div className="flex flex-wrap items-center gap-2">
            <span
              className={`rounded-full border px-2.5 py-0.5 text-[10px] font-black uppercase tracking-wider ${
                match.category === 'live'
                  ? 'bg-rose-500/20 border-rose-500/40 text-rose-300'
                  : match.category === 'upcoming'
                  ? 'bg-[#38BDF8]/15 border-[#38BDF8]/40 text-[#38BDF8]'
                  : 'bg-[#19D879]/15 border-[#19D879]/40 text-[#19D879]'
              }`}
            >
              {match.category === 'live' ? 'REAL LIVE' : match.category === 'upcoming' ? 'UPCOMING' : 'COMPLETED'}
            </span>
            <span className="font-mono-num text-[11px] uppercase text-[#94A3B8]">
              {match.match_type || 'Match'} &bull; {match.source === 'sportscore' ? 'SportScore' : 'CricketData.org'}
            </span>
          </div>
          {scorecard?.updated_at_ist && (
            <span className="text-[11px] text-[#94A3B8]">Updated {scorecard.updated_at_ist}</span>
          )}
        </div>

        <h1 className="mt-4 font-heading text-2xl sm:text-3xl font-bold text-[#F8FAFC] leading-tight">
          {match.name}
        </h1>

        {match.team_info?.length > 0 && (
          <div className="mt-4 flex flex-wrap items-center gap-5">
            {match.team_info.slice(0, 2).map((ti, idx) => (
              <div key={idx} className="flex items-center gap-2.5">
                {ti.img && (
                  <img
                    src={ti.img}
                    alt=""
                    aria-hidden="true"
                    className="h-8 w-8 rounded-full object-cover border border-white/20 bg-slate-800"
                    onError={(e) => { e.currentTarget.style.display = 'none'; }}
                  />
                )}
                <span className="font-heading text-base font-bold text-[#F8FAFC]">{ti.name || ti.short}</span>
              </div>
            ))}
          </div>
        )}

        {match.score_lines?.length > 0 && (
          <div className="mt-4 grid grid-cols-1 sm:grid-cols-2 gap-3">
            {match.score_lines.map((line, i) => (
              <div key={i} className="rounded-xl bg-[#050811]/80 border border-white/10 px-4 py-3 font-mono-num text-sm sm:text-base font-bold text-[#19D879]">
                {line}
              </div>
            ))}
          </div>
        )}

        <p className="mt-4 text-sm font-semibold text-[#38BDF8]">{match.status}</p>
      </section>

      {/* Cricinfo-Style 5-Tab Navigation */}
      <div className="flex items-center gap-1.5 overflow-x-auto pro-scroll pb-1" role="tablist" aria-label="Match Centre tabs">
        {MATCH_TABS.map(({ id: tabId, label, icon: Icon }) => (
          <button
            key={tabId}
            type="button"
            role="tab"
            aria-selected={tab === tabId}
            onClick={() => selectTab(tabId)}
            className={`inline-flex shrink-0 items-center gap-1.5 rounded-xl px-4 py-2 text-xs sm:text-sm font-bold transition-colors cursor-pointer border ${
              tab === tabId
                ? 'bg-[#19D879]/15 text-[#19D879] border-[#19D879]/40'
                : 'bg-[#0B1220] text-[#94A3B8] border-white/10 hover:text-white'
            }`}
          >
            <Icon className="h-3.5 w-3.5" aria-hidden="true" />
            {label}
          </button>
        ))}
      </div>

      {/* Scorecard Status / Cooldown Banner (shown once; suppressed when Scorecard tab empty state already displays it) */}
      {(scStatus !== 'available' || scorecard?.is_stale) &&
        (tab === 'summary' || tab === 'stats' || (tab === 'scorecard' && Boolean(currentInn))) && (
          <div
            role="status"
            className={`glass-panel flex flex-wrap items-center justify-between gap-3 rounded-2xl px-4 py-3 text-xs border ${
              scStatus === 'rate_limited' || scorecard?.refresh_status === 'rate_limited'
                ? 'border-amber-500/40 bg-amber-500/10 text-amber-100'
                : 'border-white/15 text-[#94A3B8]'
            }`}
          >
            <span className="flex items-center gap-2">
              <AlertCircle
                className={`h-4 w-4 shrink-0 ${
                  scStatus === 'rate_limited' || scorecard?.refresh_status === 'rate_limited'
                    ? 'text-amber-400'
                    : 'text-[#38BDF8]'
                }`}
                aria-hidden="true"
              />
              {scorecard?.is_stale
                ? `Showing cached scorecard${scorecard.updated_at_ist ? ` (updated ${scorecard.updated_at_ist})` : ''}. ${scMessage}`
                : scMessage}
            </span>
            <button
              type="button"
              disabled={retryingScorecard}
              onClick={() => fetchScorecardOnly(id)}
              className="inline-flex items-center gap-1.5 rounded-lg border border-white/20 bg-[#0B1220] px-3 py-1.5 font-semibold text-[#F8FAFC] hover:border-[#19D879]/50 hover:text-[#19D879] disabled:opacity-50 transition cursor-pointer"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${retryingScorecard ? 'animate-spin' : ''}`} aria-hidden="true" />
              {retryingScorecard ? 'Retrying...' : 'Retry Scorecard'}
            </button>
          </div>
        )}

      {/* TAB 1: SUMMARY */}
      {tab === 'summary' && (
        <div className="grid grid-cols-1 gap-5 md:grid-cols-2">
          <div className="glass-panel rounded-2xl p-5 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <h2 className="font-heading text-base font-bold text-[#F8FAFC]">Top Performers (Bat)</h2>
              {topBatters.length > 0 && (
                <button
                  type="button"
                  onClick={() => selectTab('scorecard')}
                  className="text-[11px] font-semibold text-[#38BDF8] hover:underline cursor-pointer"
                >
                  Full Scorecard
                </button>
              )}
            </div>
            {topBatters.length === 0 ? (
              <p className="text-xs text-[#94A3B8]">
                {scStatus === 'rate_limited'
                  ? 'Waiting for provider rate-limit cooldown to load batting figures.'
                  : 'No batting figures available yet for this match.'}
              </p>
            ) : (
              <div className="space-y-2">
                {topBatters.slice(0, 5).map((b, i) => (
                  <div key={`${b.name}-${i}`} className="flex items-center justify-between gap-2 rounded-xl bg-[#050811]/75 border border-white/10 px-3.5 py-2.5 text-xs">
                    <div className="min-w-0">
                      <p className="font-bold text-[#F8FAFC] truncate">{b.name}</p>
                      <p className={`truncate text-[11px] ${b.is_not_out ? 'text-[#19D879]' : 'text-[#94A3B8]'}`}>
                        {b.dismissal} &bull; {b.fours}x4 {b.sixes}x6
                      </p>
                    </div>
                    <div className="text-right shrink-0">
                      <span className="font-mono-num font-bold text-[#19D879] block">
                        {b.runs}{b.is_not_out ? '*' : ''} ({b.balls})
                      </span>
                      <span className="font-mono-num text-[10px] text-[#38BDF8]">SR {Number(b.sr || 0).toFixed(1)}</span>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="glass-panel rounded-2xl p-5 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <h2 className="font-heading text-base font-bold text-[#F8FAFC]">Top Performers (Bowl)</h2>
              {topBowlers.length > 0 && (
                <button
                  type="button"
                  onClick={() => selectTab('scorecard')}
                  className="text-[11px] font-semibold text-[#38BDF8] hover:underline cursor-pointer"
                >
                  Full Scorecard
                </button>
              )}
            </div>
            {topBowlers.length === 0 ? (
              <p className="text-xs text-[#94A3B8]">
                {scStatus === 'rate_limited'
                  ? 'Waiting for provider rate-limit cooldown to load bowling figures.'
                  : 'No bowling figures available yet for this match.'}
              </p>
            ) : (
              <div className="space-y-2">
                {topBowlers.slice(0, 5).map((bw, i) => (
                  <div key={`${bw.name}-${i}`} className="flex items-center justify-between gap-2 rounded-xl bg-[#050811]/75 border border-white/10 px-3.5 py-2.5 text-xs">
                    <div className="min-w-0">
                      <p className="font-bold text-[#F8FAFC] truncate">{bw.name}</p>
                      <p className="text-[11px] text-[#94A3B8]">
                        {bw.overs} ov &bull; M {bw.maidens ?? 0} &bull; Econ {Number(bw.econ || 0).toFixed(2)}
                      </p>
                    </div>
                    <span className="font-mono-num font-bold text-[#38BDF8] shrink-0">
                      {bw.wickets}/{bw.runs}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* TAB 2: FULL SCORECARD */}
      {tab === 'scorecard' && (
        <section aria-label="Full Scorecard" className="glass-panel rounded-3xl overflow-hidden">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/10 px-5 py-4">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="font-heading text-lg font-bold text-[#F8FAFC]">Full Scorecard</h2>
              {scorecard?.is_cached && (
                <span className="rounded-full bg-white/5 border border-white/15 px-2 py-0.5 text-[10px] font-semibold text-[#94A3B8]">
                  Cached
                </span>
              )}
            </div>
            {inningsList.length > 0 && (
              <div className="flex flex-wrap gap-1.5" role="tablist" aria-label="Innings selector">
                {inningsList.map((inn, idx) => (
                  <button
                    key={`${inn.inning}-${idx}`}
                    type="button"
                    role="tab"
                    aria-selected={activeInning === idx}
                    onClick={() => setActiveInning(idx)}
                    className={`rounded-lg px-3 py-1.5 text-xs font-bold transition-colors cursor-pointer border ${
                      activeInning === idx
                        ? 'bg-[#19D879]/15 text-[#19D879] border-[#19D879]/40'
                        : 'bg-[#050811] text-[#94A3B8] border-white/10 hover:text-white'
                    }`}
                  >
                    {inn.inning}
                  </button>
                ))}
              </div>
            )}
          </div>

          {!currentInn ? (
            <div className="p-8 text-center text-sm text-[#94A3B8] space-y-3">
              <p>{scMessage}</p>
              <button
                type="button"
                disabled={retryingScorecard}
                onClick={() => fetchScorecardOnly(id)}
                className="inline-flex items-center gap-1.5 rounded-xl border border-white/20 bg-[#0B1220] px-4 py-2 text-xs font-semibold text-[#F8FAFC] hover:border-[#19D879]/50 hover:text-[#19D879] disabled:opacity-50 transition cursor-pointer"
              >
                <RefreshCw className={`h-3.5 w-3.5 ${retryingScorecard ? 'animate-spin' : ''}`} aria-hidden="true" />
                {retryingScorecard ? 'Retrying...' : 'Retry Scorecard'}
              </button>
            </div>
          ) : (
            <div className="divide-y divide-white/10">
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs sm:text-sm">
                  <thead className="bg-[#0B1220] text-[11px] uppercase tracking-wider text-[#94A3B8]">
                    <tr>
                      <th className="px-5 py-3 font-semibold">Batter</th>
                      <th className="px-3 py-3 font-semibold text-right">R</th>
                      <th className="px-3 py-3 font-semibold text-right">B</th>
                      <th className="px-3 py-3 font-semibold text-right">4s</th>
                      <th className="px-3 py-3 font-semibold text-right">6s</th>
                      <th className="px-5 py-3 font-semibold text-right">SR</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-white/5">
                    {currentInn.batting.map((b, i) => (
                      <tr key={`${b.name}-${i}`} className="hover:bg-white/5">
                        <td className="px-5 py-3">
                          <p className="font-semibold text-[#F8FAFC]">
                            {b.name}{b.is_not_out ? '*' : ''}
                          </p>
                          <p className={`text-[11px] ${b.is_not_out ? 'text-[#19D879]' : 'text-[#94A3B8]'}`}>
                            {b.dismissal}
                          </p>
                        </td>
                        <td className="font-mono-num px-3 py-3 text-right font-bold text-[#F8FAFC]">{b.runs}</td>
                        <td className="font-mono-num px-3 py-3 text-right text-[#94A3B8]">{b.balls}</td>
                        <td className="font-mono-num px-3 py-3 text-right text-[#94A3B8]">{b.fours}</td>
                        <td className="font-mono-num px-3 py-3 text-right text-[#94A3B8]">{b.sixes}</td>
                        <td className="font-mono-num px-5 py-3 text-right text-[#38BDF8]">{Number(b.sr || 0).toFixed(1)}</td>
                      </tr>
                    ))}
                  </tbody>
                  <tfoot className="bg-[#050811]/70 text-xs text-[#94A3B8] border-t border-white/10">
                    <tr>
                      <td className="px-5 py-2.5" colSpan={6}>
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <span>
                            Extras: <strong className="font-mono-num text-[#F8FAFC]">{currentInn.extras?.total ?? 0}</strong>
                            <span className="ml-1.5 text-[11px]">
                              (b {currentInn.extras?.b ?? 0}, lb {currentInn.extras?.lb ?? 0}, w {currentInn.extras?.w ?? 0}, nb {currentInn.extras?.nb ?? 0})
                            </span>
                          </span>
                          <span className="font-mono-num font-bold text-[#19D879]">
                            Total: {currentInn.totals?.runs ?? 0}/{currentInn.totals?.wickets ?? 0}
                            {currentInn.totals?.overs ? ` (${currentInn.totals.overs} ov)` : ''}
                          </span>
                        </div>
                      </td>
                    </tr>
                  </tfoot>
                </table>
              </div>

              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs sm:text-sm">
                  <thead className="bg-[#0B1220] text-[11px] uppercase tracking-wider text-[#94A3B8]">
                    <tr>
                      <th className="px-5 py-3 font-semibold">Bowler</th>
                      <th className="px-2.5 py-3 font-semibold text-right">O</th>
                      <th className="px-2.5 py-3 font-semibold text-right">M</th>
                      <th className="px-2.5 py-3 font-semibold text-right">R</th>
                      <th className="px-2.5 py-3 font-semibold text-right">W</th>
                      <th className="px-2.5 py-3 font-semibold text-right">Wd</th>
                      <th className="px-2.5 py-3 font-semibold text-right">NB</th>
                      <th className="px-5 py-3 font-semibold text-right">Econ</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-white/5">
                    {currentInn.bowling.map((bw, i) => (
                      <tr key={`${bw.name}-${i}`} className="hover:bg-white/5">
                        <td className="px-5 py-3 font-semibold text-[#F8FAFC]">{bw.name}</td>
                        <td className="font-mono-num px-2.5 py-3 text-right text-[#94A3B8]">{bw.overs}</td>
                        <td className="font-mono-num px-2.5 py-3 text-right text-[#94A3B8]">{bw.maidens ?? 0}</td>
                        <td className="font-mono-num px-2.5 py-3 text-right text-[#94A3B8]">{bw.runs}</td>
                        <td className="font-mono-num px-2.5 py-3 text-right font-bold text-[#19D879]">{bw.wickets}</td>
                        <td className="font-mono-num px-2.5 py-3 text-right text-[#94A3B8]">{bw.wides ?? 0}</td>
                        <td className="font-mono-num px-2.5 py-3 text-right text-[#94A3B8]">{bw.no_balls ?? 0}</td>
                        <td className="font-mono-num px-5 py-3 text-right text-[#38BDF8]">{Number(bw.econ || 0).toFixed(2)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </section>
      )}

      {/* TAB 3: COMMENTARY */}
      {tab === 'commentary' && (
        <section className="glass-panel rounded-2xl p-6 text-sm text-[#94A3B8] flex items-start gap-3">
          <Info className="h-5 w-5 shrink-0 text-[#38BDF8] mt-0.5" aria-hidden="true" />
          <div>
            <p className="font-semibold text-[#F8FAFC]">Ball-by-Ball Commentary Status</p>
            <p className="mt-1 text-xs">
              {ballsNote || 'Ball-by-ball commentary is not provided by CricketData.org on this subscription tier. Krikbuzz Live never fabricates fake commentary.'}
            </p>
          </div>
        </section>
      )}

      {/* TAB 4: STATISTICS (REAL CHARTS FROM SCORECARD) */}
      {tab === 'stats' && (
        <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
          <section className="glass-panel rounded-2xl p-5">
            <h2 className="font-heading text-base font-bold text-[#F8FAFC] mb-4">Top Run Scorers</h2>
            {topBatters.length === 0 ? (
              <p className="text-xs text-[#94A3B8]">No batting statistics available yet.</p>
            ) : (
              <div className="h-72">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={topBatters} margin={{ top: 8, right: 12, left: -16, bottom: 48 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" vertical={false} />
                    <XAxis dataKey="name" tick={{ fill: '#94a3b8', fontSize: 10 }} angle={-18} textAnchor="end" interval={0} />
                    <YAxis tick={{ fill: '#94a3b8', fontSize: 10 }} />
                    <Tooltip contentStyle={{ backgroundColor: '#0b1220', borderColor: '#334155', fontSize: '12px' }} />
                    <Bar dataKey="runs" fill="#19D879" radius={[6, 6, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            )}
          </section>

          <section className="glass-panel rounded-2xl p-5">
            <h2 className="font-heading text-base font-bold text-[#F8FAFC] mb-4">Top Wicket Takers</h2>
            {topBowlers.length === 0 ? (
              <p className="text-xs text-[#94A3B8]">No bowling statistics available yet.</p>
            ) : (
              <div className="h-72">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={topBowlers} margin={{ top: 8, right: 12, left: -16, bottom: 48 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" vertical={false} />
                    <XAxis dataKey="name" tick={{ fill: '#94a3b8', fontSize: 10 }} angle={-18} textAnchor="end" interval={0} />
                    <YAxis tick={{ fill: '#94a3b8', fontSize: 10 }} allowDecimals={false} />
                    <Tooltip contentStyle={{ backgroundColor: '#0b1220', borderColor: '#334155', fontSize: '12px' }} />
                    <Bar dataKey="wickets" fill="#38BDF8" radius={[6, 6, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            )}
          </section>
        </div>
      )}

      {/* TAB 5: MATCH INFORMATION */}
      {tab === 'info' && (
        <section className="glass-panel rounded-2xl p-5 space-y-3 text-sm">
          <h2 className="font-heading text-base font-bold text-[#F8FAFC]">Match Information</h2>
          <dl className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
            <div className="rounded-xl bg-[#050811]/75 border border-white/10 p-3">
              <dt className="text-[#94A3B8] mb-0.5 flex items-center gap-1"><Calendar className="h-3.5 w-3.5" /> Date &amp; Time</dt>
              <dd className="font-semibold text-[#F8FAFC]">{match.date_time_ist || 'TBD'}</dd>
            </div>
            <div className="rounded-xl bg-[#050811]/75 border border-white/10 p-3">
              <dt className="text-[#94A3B8] mb-0.5 flex items-center gap-1"><MapPin className="h-3.5 w-3.5" /> Venue</dt>
              <dd className="font-semibold text-[#F8FAFC]">{match.venue || 'Not specified'}</dd>
            </div>
            <div className="rounded-xl bg-[#050811]/75 border border-white/10 p-3">
              <dt className="text-[#94A3B8] mb-0.5 flex items-center gap-1"><Trophy className="h-3.5 w-3.5" /> Toss</dt>
              <dd className="font-semibold text-[#F8FAFC]">
                {scorecard?.toss_winner
                  ? `${scorecard.toss_winner} elected to ${scorecard.toss_choice || 'play'}`
                  : 'Not available'}
              </dd>
            </div>
            <div className="rounded-xl bg-[#050811]/75 border border-white/10 p-3">
              <dt className="text-[#94A3B8] mb-0.5">Format &amp; Provider</dt>
              <dd className="font-semibold text-[#F8FAFC] uppercase">
                {match.match_type || 'Match'} &bull; {match.source === 'sportscore' ? 'SportScore' : 'CricketData.org'}
              </dd>
            </div>
          </dl>
        </section>
      )}

      {/* Grounded AI Match Centre */}
      <section aria-label="AI Match Centre" className="glass-panel rounded-3xl p-5 sm:p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="font-heading text-lg font-bold text-[#F8FAFC] flex items-center gap-2">
            <Bot className="h-5 w-5 text-[#38BDF8]" aria-hidden="true" />
            AI Match Centre
          </h2>
          <span
            className={`rounded-full border px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wider ${
              scStatus === 'available'
                ? 'bg-[#19D879]/15 border-[#19D879]/35 text-[#19D879]'
                : 'bg-amber-500/15 border-amber-500/35 text-amber-200'
            }`}
          >
            {scStatus === 'available' ? 'Grounded in Official Scorecard' : 'Basic Match Data Only'}
          </span>
        </div>

        <div className="grid grid-cols-1 gap-4 md:grid-cols-12 md:items-center">
          <div className="md:col-span-3 h-32 rounded-2xl bg-[#050811]/80 border border-white/10 overflow-hidden">
            <WebGLGuard fallback={<div className="flex h-full items-center justify-center"><div className="h-14 w-14 rounded-full bg-gradient-to-br from-[#19D879] to-[#38BDF8] animate-pulse" /></div>}>
              <Suspense fallback={<div className="flex h-full items-center justify-center"><div className="h-14 w-14 rounded-full bg-gradient-to-br from-[#19D879] to-[#38BDF8] animate-pulse" /></div>}>
                <AIOrbScene thinking={asking} />
              </Suspense>
            </WebGLGuard>
          </div>

          <div className="md:col-span-9 space-y-3">
            <div className="flex flex-wrap gap-1.5">
              {REAL_QUICK_QUESTIONS.map((q) => (
                <button
                  key={q}
                  type="button"
                  onClick={() => handleAsk(q)}
                  className="rounded-lg border border-white/15 bg-[#050811]/80 px-2.5 py-1.5 text-[11px] font-medium text-[#94A3B8] hover:border-[#38BDF8]/50 hover:text-[#38BDF8] transition-colors cursor-pointer"
                >
                  {q}
                </button>
              ))}
            </div>

            <div className="pro-scroll max-h-40 space-y-2 overflow-y-auto rounded-xl border border-white/10 bg-[#050811]/75 p-3">
              {aiHistory.length === 0 ? (
                <p className="text-xs text-[#94A3B8]">
                  Ask about this match&apos;s top scorer, bowling figures, toss, venue, or final result.
                </p>
              ) : (
                aiHistory.map((item) => (
                  <div
                    key={item.id}
                    className={`rounded-lg px-3 py-2 text-xs ${
                      item.role === 'user'
                        ? 'ml-8 bg-[#0B1220] border border-white/10 text-[#F8FAFC]'
                        : 'mr-8 bg-[#19D879]/10 border border-[#19D879]/30 text-[#F8FAFC]'
                    }`}
                  >
                    <span className="block text-[10px] font-bold uppercase text-[#94A3B8] mb-0.5">
                      {item.role === 'user' ? 'You' : 'Krikbuzz AI'}
                    </span>
                    {item.text}
                  </div>
                ))
              )}
              {asking && <p className="text-xs text-[#38BDF8] animate-pulse">Checking scorecard...</p>}
            </div>

            <form onSubmit={(e) => { e.preventDefault(); handleAsk(question); }} className="flex gap-2">
              <input
                type="text"
                value={question}
                onChange={(e) => setQuestion(e.target.value)}
                maxLength={400}
                placeholder="Ask about this match..."
                aria-label="Ask a question about this match"
                className="h-10 flex-1 rounded-xl border border-white/15 bg-[#050811] px-3.5 text-sm text-[#F8FAFC] placeholder:text-slate-500 focus:border-[#38BDF8]"
              />
              <button
                type="submit"
                disabled={asking || !question.trim()}
                aria-label="Send AI question"
                className="inline-flex h-10 w-10 items-center justify-center rounded-xl bg-[#38BDF8] text-[#050811] font-bold hover:bg-sky-300 disabled:opacity-50 transition cursor-pointer"
              >
                <Send className="h-4 w-4" aria-hidden="true" />
              </button>
            </form>
          </div>
        </div>
      </section>
    </main>
  );
}
