import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { Users, ArrowRight } from 'lucide-react';
import { matchApi } from '../services/api';

export default function TeamsPage() {
  const [matches, setMatches] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    Promise.all([matchApi.live(), matchApi.upcoming(), matchApi.recent()])
      .then(([l, u, r]) => setMatches([...(l.matches || []), ...(u.matches || []), ...(r.matches || [])]))
      .catch(() => setMatches([]))
      .finally(() => setLoading(false));
  }, []);

  const teamsList = useMemo(() => {
    const map = new Map();
    for (const m of matches) {
      const entries = (m.team_info && m.team_info.length > 0)
        ? m.team_info
        : (m.teams || []).map((name) => ({ name, short: String(name).slice(0, 3).toUpperCase(), img: '' }));
      for (const ti of entries) {
        const name = (ti.name || '').trim();
        if (!name || /^tbc$/i.test(name)) continue;
        if (!map.has(name)) {
          map.set(name, { name, short: ti.short || '', img: ti.img || '', count: 0, sampleMatchId: m.id });
        }
        map.get(name).count += 1;
      }
    }
    return Array.from(map.values()).sort((a, b) => b.count - a.count || a.name.localeCompare(b.name));
  }, [matches]);

  return (
    <main className="mx-auto max-w-6xl px-4 py-7 sm:px-6 space-y-6">
      <div className="border-b border-white/10 pb-4">
        <h1 className="font-heading text-2xl sm:text-3xl font-bold text-[#F8FAFC] flex items-center gap-2.5">
          <Users className="h-6 w-6 text-[#19D879]" aria-hidden="true" />
          Teams Directory
        </h1>
        <p className="text-xs sm:text-sm text-[#94A3B8] mt-1">
          Participating teams from active live, upcoming, and recent matches.
        </p>
      </div>

      {loading ? (
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
          {[1, 2, 3, 4].map((i) => <div key={i} className="glass-panel h-24 animate-pulse rounded-2xl" />)}
        </div>
      ) : teamsList.length === 0 ? (
        <div className="glass-panel rounded-2xl p-8 text-center text-sm text-[#94A3B8]">
          No teams returned right now.
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4">
          {teamsList.map((t) => (
            <Link
              key={t.name}
              to={`/match/${t.sampleMatchId}`}
              className="glass-panel rounded-2xl p-4 hover:border-[#19D879]/50 transition-all flex items-center justify-between gap-3 group"
            >
              <div className="flex items-center gap-3 min-w-0">
                {t.img ? (
                  <img
                    src={t.img}
                    alt=""
                    aria-hidden="true"
                    loading="lazy"
                    className="h-9 w-9 rounded-full object-cover border border-white/20 bg-slate-800 shrink-0"
                    onError={(e) => { e.currentTarget.style.display = 'none'; }}
                  />
                ) : (
                  <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[#182235] text-xs font-bold text-[#19D879]">
                    {t.short || t.name.slice(0, 2).toUpperCase()}
                  </div>
                )}
                <div className="min-w-0">
                  <p className="font-heading text-sm font-bold text-[#F8FAFC] truncate group-hover:text-[#19D879]">
                    {t.name}
                  </p>
                  <p className="text-[11px] text-[#94A3B8]">
                    {t.count} match{t.count === 1 ? '' : 'es'}
                  </p>
                </div>
              </div>
              <ArrowRight className="h-3.5 w-3.5 shrink-0 text-[#94A3B8] group-hover:text-[#19D879]" aria-hidden="true" />
            </Link>
          ))}
        </div>
      )}
    </main>
  );
}
