import { Radio } from 'lucide-react';

export default function LiveTicker({ match, latestBall }) {
  const items = [];
  if (match) {
    items.push(
      `LIVE: ${match.team1_short} vs ${match.team2_short} • ${match.batting_team.toUpperCase()} ${match.runs}/${match.wickets} (${match.overs} ov)`
    );
    items.push(`CRR: ${match.run_rate.toFixed(2)}${match.target ? ` • TARGET: ${match.target}` : ''}`);
  }
  if (latestBall) {
    const tag = latestBall.is_wicket
      ? `WICKET! ${latestBall.batsman} OUT`
      : latestBall.runs_off_bat === 6
      ? `SIX! ${latestBall.batsman} launches ${latestBall.bowler}`
      : latestBall.runs_off_bat === 4
      ? `FOUR! ${latestBall.batsman} finds the rope`
      : `LAST BALL: ${latestBall.bowler} to ${latestBall.batsman}, ${latestBall.total_runs} run${latestBall.total_runs === 1 ? '' : 's'}`;
    items.push(tag);
  }
  items.push('AI-MODERATED FAN CHAT OPEN');
  items.push('PREDICT NEXT OVER BUCKET: 0-5 / 6-10 / 11+');

  const tickerText = items.join('   ◆   ');

  return (
    <div className="relative overflow-hidden border-b border-[#22c55e]/20 bg-gradient-to-r from-[#051020] via-[#071a14] to-[#051020]">
      <div className="mx-auto flex max-w-7xl items-center">
        <div className="z-10 flex shrink-0 items-center gap-1.5 bg-[#ef4444] px-3 py-1.5 text-[10px] font-black uppercase tracking-widest text-white shadow-md">
          <Radio className="h-3 w-3 animate-pulse" aria-hidden="true" />
          Live
        </div>
        <div className="flex-1 overflow-hidden py-1.5">
          <div className="ticker-track whitespace-nowrap font-heading text-[11px] font-semibold tracking-wider text-slate-200">
            <span className="inline-block pr-16">{tickerText}</span>
            <span className="inline-block pr-16" aria-hidden="true">{tickerText}</span>
          </div>
        </div>
      </div>
    </div>
  );
}
