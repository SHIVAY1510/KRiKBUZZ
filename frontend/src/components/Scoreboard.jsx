import { Play, Pause, Wifi, WifiOff } from 'lucide-react';
import { ResponsiveContainer, AreaChart, Area, Tooltip, YAxis, CartesianGrid } from 'recharts';
import TeamBadge from './TeamBadge';
import EventBanner from './EventBanner';

function ballChipStyle(ball) {
  if (ball.is_wicket) return 'bg-rose-500 text-white border-rose-400/60';
  if (ball.runs_off_bat === 6) return 'bg-[#20D675] text-[#070B14] border-[#20D675]';
  if (ball.runs_off_bat === 4) return 'bg-[#38BDF8] text-[#070B14] border-[#38BDF8]';
  if (!ball.is_legal) return 'bg-amber-500 text-[#070B14] border-amber-400';
  return 'bg-[#182235] text-[#F8FAFC] border-slate-700';
}

function ballChipLabel(ball) {
  if (ball.is_wicket) return 'W';
  if (ball.extra_type === 'wide') return 'WD';
  if (ball.extra_type === 'no-ball') return `${ball.total_runs}NB`;
  return String(ball.total_runs);
}

function WicketDot(props) {
  const { cx, cy, payload } = props;
  if (!payload?.isWicket || cx == null || cy == null) return null;
  return <circle cx={cx} cy={cy} r={4} fill="#ef4444" stroke="#111827" strokeWidth={1.5} />;
}

export default function Scoreboard({
  match,
  balls,
  wsStatus,
  user,
  onSimulate,
  simulating,
  isPaused,
  onTogglePause,
}) {
  if (!match) return null;

  const latestBall = balls[balls.length - 1];
  const lastSix = balls.slice(-6);

  // Compute legal balls bowled and Required Run Rate (when chasing target in innings 2)
  const oversParts = String(match.overs || '0.0').split('.');
  const legalBallsBowled = parseInt(oversParts[0] || '0', 10) * 6 + parseInt(oversParts[1] || '0', 10);
  const ballsRemaining = Math.max(0, 120 - legalBallsBowled);
  const runsNeeded = match.target ? Math.max(0, match.target - match.runs) : null;
  const rrr =
    match.target && ballsRemaining > 0 ? ((runsNeeded / ballsRemaining) * 6).toFixed(2) : null;

  // Contiguous current-innings balls for chart
  const currentInningsBalls = [];
  for (let i = balls.length - 1; i >= 0 && currentInningsBalls.length < 24; i -= 1) {
    const b = balls[i];
    if ((b.score?.innings ?? b.innings) !== match.current_innings) break;
    if (currentInningsBalls.length > 0 && (b.score?.runs ?? 0) > (currentInningsBalls[0].score?.runs ?? 0)) {
      break;
    }
    currentInningsBalls.unshift(b);
  }
  const chartData = currentInningsBalls.map((b) => ({
    ball: `${b.over - 1}.${b.ball_in_over}`,
    runs: b.score?.runs ?? 0,
    isWicket: Boolean(b.is_wicket),
  }));

  const battingCode = match.current_innings === 1 ? match.team1_short : match.team2_short;
  const bowlingCode = match.current_innings === 1 ? match.team2_short : match.team1_short;

  const statusLine = match.target
    ? runsNeeded === 0
      ? `${match.batting_team} reached target ${match.target}`
      : `${match.batting_team} need ${runsNeeded} runs in ${ballsRemaining} balls`
    : `${match.batting_team} batting • Innings ${match.current_innings} of 2`;

  let eventBanner = null;
  if (latestBall) {
    const overLabel = `${latestBall.over - 1}.${latestBall.ball_in_over}`;
    if (latestBall.is_wicket) {
      eventBanner = {
        seq: latestBall.seq,
        kind: 'wicket',
        subtitle: `${latestBall.batsman} (${latestBall.wicket_type || 'out'}) • b ${latestBall.bowler}`,
        overLabel,
      };
    } else if (latestBall.runs_off_bat === 6) {
      eventBanner = {
        seq: latestBall.seq,
        kind: 'six',
        subtitle: `${latestBall.batsman} launches ${latestBall.bowler} over the ropes`,
        overLabel,
      };
    } else if (latestBall.runs_off_bat === 4) {
      eventBanner = {
        seq: latestBall.seq,
        kind: 'four',
        subtitle: `${latestBall.batsman} hits boundary off ${latestBall.bowler}`,
        overLabel,
      };
    }
  }

  return (
    <div className="space-y-3">
      {eventBanner && <EventBanner event={eventBanner} />}

      <section aria-label="Live Match Scoreboard" className="cb-card rounded-2xl overflow-hidden">
        {/* Top status strip */}
        <div className="flex flex-wrap items-center justify-between gap-2 bg-[#182235] px-4 py-2.5 border-b border-slate-700/60">
          <div className="flex flex-wrap items-center gap-2.5">
            <TeamBadge code={match.team1_short} size="sm" />
            <span className="text-[11px] font-bold text-[#94A3B8]">vs</span>
            <TeamBadge code={match.team2_short} size="sm" />
            <span className="hidden sm:inline text-xs text-[#94A3B8] border-l border-slate-700 pl-2.5">
              {match.title}
            </span>
          </div>

          <div className="flex items-center gap-1.5">
            <span
              className={`inline-flex h-7 items-center gap-1.5 rounded-md px-2 text-[11px] font-semibold border ${
                wsStatus === 'connected'
                  ? 'bg-[#20D675]/15 text-[#20D675] border-[#20D675]/35'
                  : 'bg-amber-500/15 text-amber-300 border-amber-500/35'
              }`}
            >
              {wsStatus === 'connected' ? <Wifi className="h-3 w-3" aria-hidden="true" /> : <WifiOff className="h-3 w-3" aria-hidden="true" />}
              {wsStatus === 'connected' ? (isPaused ? 'Paused' : 'Live') : 'Reconnecting'}
            </span>

            <button
              type="button"
              onClick={onTogglePause}
              aria-pressed={isPaused}
              className="inline-flex h-7 items-center gap-1 rounded-md border border-slate-700 bg-[#111827] px-2.5 text-[11px] font-medium text-[#F8FAFC] hover:border-slate-500 transition-colors cursor-pointer"
            >
              {isPaused ? <Play className="h-3 w-3 text-[#20D675]" aria-hidden="true" /> : <Pause className="h-3 w-3 text-[#94A3B8]" aria-hidden="true" />}
              {isPaused ? 'Resume' : 'Pause'}
            </button>

            {user?.role === 'admin' && (
              <button
                type="button"
                onClick={onSimulate}
                disabled={simulating}
                className="inline-flex h-7 items-center gap-1 rounded-md bg-amber-500 px-2.5 text-[11px] font-bold text-[#070B14] hover:bg-amber-400 disabled:opacity-50 transition-colors cursor-pointer"
              >
                <Play className="h-3 w-3 fill-current" aria-hidden="true" />
                {simulating ? '...' : 'Simulate'}
              </button>
            )}
          </div>
        </div>

        {/* Main scoreboard body */}
        <div className="p-4 sm:p-6 grid grid-cols-1 gap-6 lg:grid-cols-12 lg:items-center">
          <div className="lg:col-span-7 space-y-4">
            <span className="sr-only" role="status" aria-atomic="true">
              {match.batting_team} {match.runs} for {match.wickets} in {match.overs} overs
            </span>

            <div className="flex flex-wrap items-center justify-between gap-4">
              <div className="flex items-center gap-3.5">
                <TeamBadge code={battingCode} size="md" />
                <div>
                  <div className="flex items-baseline gap-2.5">
                    <span className="font-heading font-mono-num text-4xl sm:text-5xl font-bold text-[#F8FAFC] leading-none">
                      {match.runs}/{match.wickets}
                    </span>
                    <span className="font-mono-num text-base sm:text-lg font-semibold text-[#94A3B8]">
                      ({match.overs} ov)
                    </span>
                  </div>
                  <p className="mt-1 text-xs font-medium text-[#38BDF8]">{statusLine}</p>
                </div>
              </div>
            </div>

            {/* Key stats strip */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
              <div className="cb-card-secondary rounded-xl px-3 py-2">
                <span className="block text-[10px] font-semibold uppercase tracking-wider text-[#94A3B8]">CRR</span>
                <span className="font-mono-num text-sm font-bold text-[#20D675]">{match.run_rate.toFixed(2)}</span>
              </div>
              <div className="cb-card-secondary rounded-xl px-3 py-2">
                <span className="block text-[10px] font-semibold uppercase tracking-wider text-[#94A3B8]">
                  {rrr ? 'RRR' : 'Target'}
                </span>
                <span className="font-mono-num text-sm font-bold text-[#38BDF8]">
                  {rrr ? rrr : match.target || '1st Inn'}
                </span>
              </div>
              <div className="cb-card-secondary rounded-xl px-3 py-2">
                <span className="block text-[10px] font-semibold uppercase tracking-wider text-[#94A3B8]">Batter</span>
                <span className="text-sm font-semibold text-[#F8FAFC] truncate block">
                  {latestBall?.batsman || '—'}
                </span>
              </div>
              <div className="cb-card-secondary rounded-xl px-3 py-2">
                <span className="block text-[10px] font-semibold uppercase tracking-wider text-[#94A3B8]">Bowler</span>
                <span className="text-sm font-semibold text-[#F8FAFC] truncate block">
                  {latestBall?.bowler || '—'}
                </span>
              </div>
            </div>

            {/* Last six deliveries — single horizontal row */}
            <div className="flex items-center gap-2.5">
              <span className="shrink-0 text-[11px] font-semibold uppercase tracking-wider text-[#94A3B8]">
                Last 6
              </span>
              <div className="pro-scroll flex items-center gap-1.5 overflow-x-auto pb-0.5">
                {lastSix.length === 0 ? (
                  <span className="text-xs text-[#94A3B8]">No deliveries yet</span>
                ) : (
                  lastSix.map((b, idx) => (
                    <span
                      key={b.seq}
                      title={`Over ${b.over - 1}.${b.ball_in_over}: ${b.bowler} to ${b.batsman}`}
                      className={`font-mono-num shrink-0 inline-flex h-8 min-w-[34px] items-center justify-center rounded-lg border px-2 text-xs font-bold ${ballChipStyle(b)} ${
                        idx === lastSix.length - 1 ? 'animate-ball-pop ring-1 ring-white/40' : ''
                      }`}
                    >
                      {ballChipLabel(b)}
                    </span>
                  ))
                )}
              </div>
            </div>
          </div>

          {/* Score Progression Chart */}
          <div className="lg:col-span-5 h-36 rounded-xl bg-[#070B14] border border-slate-800 p-3">
            <div className="flex items-center justify-between px-1 mb-1">
              <span className="text-[10px] font-semibold uppercase tracking-wider text-[#94A3B8]">
                Run Progression
              </span>
              <span className="flex items-center gap-2 text-[10px] text-[#94A3B8]">
                <span className="inline-flex items-center gap-1">
                  <span className="h-2 w-2 rounded-full bg-[#20D675]" aria-hidden="true" /> Runs
                </span>
                <span className="inline-flex items-center gap-1">
                  <span className="h-2 w-2 rounded-full bg-rose-500" aria-hidden="true" /> Wicket
                </span>
              </span>
            </div>
            {chartData.length > 1 ? (
              <ResponsiveContainer width="100%" height="82%">
                <AreaChart data={chartData} margin={{ top: 6, right: 6, left: -24, bottom: 0 }}>
                  <defs>
                    <linearGradient id="cbScoreGrad" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#20D675" stopOpacity={0.35} />
                      <stop offset="95%" stopColor="#20D675" stopOpacity={0} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" vertical={false} />
                  <YAxis tick={{ fill: '#64748b', fontSize: 10 }} axisLine={false} tickLine={false} />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: '#111827',
                      borderColor: '#334155',
                      borderRadius: '8px',
                      fontSize: '12px',
                      color: '#f8fafc',
                    }}
                    labelStyle={{ color: '#94a3b8' }}
                  />
                  <Area
                    type="monotone"
                    dataKey="runs"
                    stroke="#20D675"
                    strokeWidth={2}
                    fill="url(#cbScoreGrad)"
                    dot={<WicketDot />}
                    activeDot={{ r: 4, fill: '#38BDF8', stroke: '#070B14', strokeWidth: 2 }}
                    isAnimationActive={false}
                  />
                </AreaChart>
              </ResponsiveContainer>
            ) : (
              <div className="flex h-[82%] items-center justify-center text-xs text-[#94A3B8]">
                Waiting for more deliveries...
              </div>
            )}
          </div>
        </div>
      </section>
    </div>
  );
}
