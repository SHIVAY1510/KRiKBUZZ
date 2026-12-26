import { Trophy, Award } from 'lucide-react';

function PodiumColumn({ entry, rank, heightClass, colorClass, badgeClass }) {
  if (!entry) return null;
  return (
    <div className="podium-step flex flex-col items-center justify-end text-center min-w-0">
      <div
        className={`mb-2 flex h-9 w-9 items-center justify-center rounded-full border text-xs font-black shadow-lg ${badgeClass}`}
      >
        {rank === 1 ? <Award className="h-4.5 w-4.5" aria-label="1st place" /> : rank}
      </div>
      <p className="w-full truncate text-xs font-bold text-[#F8FAFC] px-1">{entry.name}</p>
      <p className="font-mono-num text-[11px] font-black text-[#19D879] mb-1.5">
        {entry.total_points} pts
      </p>
      <div
        className={`w-full ${heightClass} rounded-t-xl border-t border-x flex flex-col items-center justify-center px-1 ${colorClass}`}
      >
        <span className="font-heading text-lg font-black opacity-90">#{rank}</span>
        <span className="text-[10px] opacity-80">
          {entry.settled_predictions === 0 && entry.pending_predictions > 0
            ? `${entry.pending_predictions} pending`
            : `${entry.correct_predictions} exact${typeof entry.accuracy === 'number' ? ` • ${entry.accuracy}%` : ''}`}
        </span>
      </div>
    </div>
  );
}

export default function Leaderboard({ entries, loading }) {
  const first = entries.find((e) => e.rank === 1) || entries[0];
  const second = entries.find((e) => e.rank === 2) || entries[1];
  const third = entries.find((e) => e.rank === 3) || entries[2];
  const rest = entries.slice(3);

  return (
    <section id="leaderboard" aria-label="3D Leaderboard Podium" className="glass-panel rounded-2xl p-5 scroll-mt-20">
      <div className="flex items-center justify-between mb-4">
        <h2 className="font-heading text-base font-bold text-[#F8FAFC] flex items-center gap-2">
          <Trophy className="h-4 w-4 text-[#FACC15]" aria-hidden="true" />
          3D Leaderboard
        </h2>
        <span className="text-[11px] text-[#94A3B8]">Live Podium</span>
      </div>

      {loading ? (
        <div className="h-40 animate-pulse rounded-xl bg-white/5" />
      ) : entries.length === 0 ? (
        <div className="cb-card-secondary rounded-xl p-6 text-center text-xs text-[#94A3B8]">
          No scored predictions yet. Lock a prediction to step onto the podium!
        </div>
      ) : (
        <>
          {/* 3D Gold / Silver / Bronze Podium */}
          <div className="perspective-stage grid grid-cols-3 items-end gap-2 pt-2 pb-1">
            {second ? (
              <PodiumColumn
                entry={second}
                rank={2}
                heightClass="h-20"
                colorClass="bg-gradient-to-b from-slate-300/30 to-slate-500/10 border-slate-300/40 text-slate-100"
                badgeClass="bg-slate-300 text-[#050811] border-white/60"
              />
            ) : (
              <div />
            )}

            {first ? (
              <PodiumColumn
                entry={first}
                rank={1}
                heightClass="h-28"
                colorClass="bg-gradient-to-b from-[#FACC15]/35 to-[#CA8A04]/10 border-[#FACC15]/60 text-[#FACC15] shadow-lg shadow-[#FACC15]/15"
                badgeClass="bg-[#FACC15] text-[#050811] border-yellow-200 shadow-[#FACC15]/40"
              />
            ) : (
              <div />
            )}

            {third ? (
              <PodiumColumn
                entry={third}
                rank={3}
                heightClass="h-16"
                colorClass="bg-gradient-to-b from-amber-700/40 to-amber-900/15 border-amber-600/50 text-amber-200"
                badgeClass="bg-amber-700 text-white border-amber-400/50"
              />
            ) : (
              <div />
            )}
          </div>

          {rest.length > 0 && (
            <div className="mt-3 space-y-1.5 border-t border-white/10 pt-3">
              {rest.map((row) => (
                <div
                  key={row.user_id}
                  className="flex items-center justify-between rounded-xl border border-white/10 bg-[#050811]/70 px-3 py-2 text-xs"
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <span className="font-mono-num w-6 text-center font-semibold text-[#94A3B8]">#{row.rank}</span>
                    <span className="font-medium text-[#F8FAFC] truncate">{row.name}</span>
                  </div>
                  <span className="font-mono-num font-bold text-[#19D879]">{row.total_points} pts</span>
                </div>
              ))}
            </div>
          )}
        </>
      )}
    </section>
  );
}
