import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { Target, Search } from 'lucide-react';
import { matchApi } from '../services/api';
import Leaderboard from '../components/Leaderboard';

export default function LeaderboardPage() {
  const [entries, setEntries] = useState([]);
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    matchApi
      .globalLeaderboard()
      .then((res) => {
        if (active) setEntries(res.leaderboard || []);
      })
      .catch(() => {
        if (active) setEntries([]);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return entries;
    return entries.filter((e) => (e.name || '').toLowerCase().includes(q));
  }, [entries, search]);

  return (
    <main className="mx-auto max-w-5xl px-4 py-7 sm:px-6 space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/10 pb-4">
        <div>
          <h1 className="font-heading text-2xl sm:text-3xl font-bold text-[#F8FAFC]">Global Leaderboard</h1>
          <p className="text-xs sm:text-sm text-[#94A3B8] mt-1">
            Rankings calculated strictly from real settled user predictions.
          </p>
        </div>

        <Link
          to="/predictions"
          className="inline-flex h-10 items-center gap-2 rounded-xl bg-[#19D879] px-4 text-xs font-black uppercase tracking-wide text-[#050811] hover:bg-[#3ee893] transition-colors"
        >
          <Target className="h-4 w-4" aria-hidden="true" />
          Make Predictions
        </Link>
      </div>

      {/* 3D Podium */}
      <Leaderboard entries={filtered} loading={loading} />

      {/* Full Searchable Standings Table */}
      <section className="glass-panel rounded-2xl overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/10 px-5 py-3.5">
          <h2 className="font-heading text-base font-bold text-[#F8FAFC]">
            All Participating Fans ({filtered.length})
          </h2>
          <div className="relative w-full sm:w-64">
            <Search className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-[#94A3B8]" aria-hidden="true" />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search username..."
              aria-label="Search leaderboard by username"
              className="h-9 w-full rounded-xl border border-white/15 bg-[#050811] pl-8 pr-3 text-xs text-[#F8FAFC] placeholder:text-slate-500 focus:border-[#19D879]"
            />
          </div>
        </div>

        {loading ? (
          <div className="p-6 text-center text-xs text-[#94A3B8]">Loading standings...</div>
        ) : filtered.length === 0 ? (
          <div className="p-8 text-center text-sm text-[#94A3B8]">
            {search.trim()
              ? 'No users match your search.'
              : 'No settled predictions yet. Create an account and predict an upcoming match winner to appear here.'}
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs sm:text-sm">
              <thead className="bg-[#0B1220] text-[11px] uppercase tracking-wider text-[#94A3B8]">
                <tr>
                  <th className="px-5 py-3 font-semibold">Rank</th>
                  <th className="px-4 py-3 font-semibold">User</th>
                  <th className="px-3 py-3 font-semibold text-right">Points</th>
                  <th className="px-3 py-3 font-semibold text-right">Exact</th>
                  <th className="px-3 py-3 font-semibold text-right">Pending</th>
                  <th className="px-3 py-3 font-semibold text-right">Settled</th>
                  <th className="px-5 py-3 font-semibold text-right">Accuracy</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/5">
                {filtered.map((row) => (
                  <tr key={row.user_id} className="hover:bg-white/5 transition-colors">
                    <td className="font-mono-num px-5 py-3 font-bold text-[#FACC15]">#{row.rank}</td>
                    <td className="px-4 py-3 font-semibold text-[#F8FAFC]">{row.name}</td>
                    <td className="font-mono-num px-3 py-3 text-right font-bold text-[#19D879]">{row.total_points}</td>
                    <td className="font-mono-num px-3 py-3 text-right text-[#F8FAFC]">{row.exact_predictions ?? row.correct_predictions}</td>
                    <td className="font-mono-num px-3 py-3 text-right text-[#FACC15]">{row.pending_predictions ?? 0}</td>
                    <td className="font-mono-num px-3 py-3 text-right text-[#94A3B8]">{row.settled_predictions ?? row.total_predictions}</td>
                    <td className="font-mono-num px-5 py-3 text-right text-[#38BDF8]">
                      {(row.settled_predictions ?? row.total_predictions) > 0 ? `${row.accuracy ?? 0}%` : '—'}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </main>
  );
}
