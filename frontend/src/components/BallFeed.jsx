import { useMemo, useState } from 'react';
import { Sparkles } from 'lucide-react';

const FILTERS = [
  { id: 'all', label: 'All' },
  { id: 'boundaries', label: '4s & 6s' },
  { id: 'wickets', label: 'Wickets' },
  { id: 'extras', label: 'Extras' },
];

export default function BallFeed({ balls, loading }) {
  const [filter, setFilter] = useState('all');

  const filtered = useMemo(() => {
    const rev = [...balls].reverse();
    if (filter === 'boundaries') return rev.filter((b) => b.runs_off_bat === 4 || b.runs_off_bat === 6);
    if (filter === 'wickets') return rev.filter((b) => b.is_wicket);
    if (filter === 'extras') return rev.filter((b) => !b.is_legal || b.extras > 0);
    return rev.slice(0, 40);
  }, [balls, filter]);

  return (
    <section
      aria-label="Ball by ball commentary"
      className="cb-card rounded-2xl p-5"
    >
      <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
        <h2 className="font-heading text-base font-bold text-[#F8FAFC] flex items-center gap-2">
          <Sparkles className="h-4 w-4 text-[#22c55e]" aria-hidden="true" />
          Live Ball-by-Ball Commentary
        </h2>
        <span className="font-mono-num text-xs text-[#94a3b8]">{balls.length} deliveries</span>
      </div>

      <div className="flex flex-wrap gap-1.5 mb-4" role="tablist" aria-label="Filter deliveries">
        {FILTERS.map((f) => (
          <button
            key={f.id}
            type="button"
            role="tab"
            aria-selected={filter === f.id}
            onClick={() => setFilter(f.id)}
            className={`min-h-[34px] rounded-xl px-3 text-xs font-semibold transition-colors duration-200 cursor-pointer border ${
              filter === f.id
                ? 'bg-[#20D675]/15 text-[#20D675] border-[#20D675]/45'
                : 'bg-[#070B14] text-[#94A3B8] border-slate-700 hover:text-[#F8FAFC] hover:border-slate-500'
            }`}
          >
            {f.label}
          </button>
        ))}
      </div>

      {loading ? (
        <div className="space-y-3">
          {[1, 2, 3].map((i) => (
            <div key={i} className="h-16 animate-pulse rounded-xl bg-[#151f33]" />
          ))}
        </div>
      ) : filtered.length === 0 ? (
        <div className="rounded-xl border border-dashed border-[#2c3b57] p-8 text-center text-sm text-[#94a3b8]">
          {filter === 'all'
            ? 'No deliveries yet. The live simulator will bowl the first ball shortly.'
            : `No ${filter} recorded yet in this match.`}
        </div>
      ) : (
        <div className="pro-scroll max-h-[480px] space-y-2.5 overflow-y-auto pr-1">
          {filtered.map((b, idx) => {
            const overLabel = `${b.over - 1}.${b.ball_in_over}${b.is_legal ? '' : '*'}`;
            const badgeColor = b.is_wicket
              ? 'bg-[#ef4444] text-white'
              : b.runs_off_bat === 6
              ? 'bg-[#22c55e] text-[#052e16]'
              : b.runs_off_bat === 4
              ? 'bg-[#38bdf8] text-[#082f49]'
              : !b.is_legal
              ? 'bg-[#fbbf24] text-[#0f172a]'
              : 'bg-[#222f48] text-[#F8FAFC]';

            return (
              <article
                key={b.seq}
                className={`flex items-start gap-3 rounded-2xl border border-[#2c3b57]/75 bg-[#090f1d]/75 p-3.5 transition-colors duration-200 hover:border-[#475569] ${
                  idx === 0 && filter === 'all' ? 'animate-ball-pop border-[#22c55e]/30' : ''
                }`}
              >
                <div className="flex flex-col items-center gap-1 min-w-[46px]">
                  <span className="font-mono-num text-[11px] font-semibold text-[#94a3b8]">{overLabel}</span>
                  <span
                    className={`font-mono-num inline-flex h-8 w-8 items-center justify-center rounded-xl text-xs font-bold ${badgeColor}`}
                  >
                    {b.is_wicket ? 'W' : b.extra_type === 'wide' ? 'WD' : b.total_runs}
                  </span>
                </div>

                <div className="flex-1 min-w-0">
                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[#94a3b8]">
                    <span className="font-semibold text-[#F8FAFC]">
                      {b.bowler} to {b.batsman}
                    </span>
                    <span className="font-mono-num text-[11px] text-[#64748b]">
                      #{b.seq} &bull; {b.score?.runs}/{b.score?.wickets}
                    </span>
                  </div>
                  <p className="mt-1 text-sm text-[#cbd5e1] leading-relaxed">
                    {b.commentary ||
                      (b.is_wicket
                        ? `WICKET! ${b.batsman} departs (${b.wicket_type || 'out'}).`
                        : `${b.total_runs} run${b.total_runs === 1 ? '' : 's'} scored.`)}
                  </p>
                </div>
              </article>
            );
          })}
        </div>
      )}
    </section>
  );
}
