import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { Layers, ArrowRight } from 'lucide-react';
import { matchApi } from '../services/api';

export default function SeriesPage() {
  const [matches, setMatches] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    Promise.all([matchApi.live(), matchApi.upcoming(), matchApi.recent()])
      .then(([l, u, r]) => setMatches([...(l.matches || []), ...(u.matches || []), ...(r.matches || [])]))
      .catch(() => setMatches([]))
      .finally(() => setLoading(false));
  }, []);

  const seriesList = useMemo(() => {
    const map = new Map();
    for (const m of matches) {
      const parts = (m.name || '').split(',');
      const seriesName = parts.length >= 3 ? parts.slice(2).join(',').trim() : m.match_type?.toUpperCase() || 'Other';
      if (!map.has(seriesName)) {
        map.set(seriesName, { name: seriesName, format: m.match_type || '', count: 0, sampleMatchId: m.id });
      }
      map.get(seriesName).count += 1;
    }
    return Array.from(map.values()).sort((a, b) => b.count - a.count);
  }, [matches]);

  return (
    <main className="mx-auto max-w-6xl px-4 py-7 sm:px-6 space-y-6">
      <div className="border-b border-white/10 pb-4">
        <h1 className="font-heading text-2xl sm:text-3xl font-bold text-[#F8FAFC] flex items-center gap-2.5">
          <Layers className="h-6 w-6 text-[#38BDF8]" aria-hidden="true" />
          Active Series &amp; Tournaments
        </h1>
        <p className="text-xs sm:text-sm text-[#94A3B8] mt-1">
          Grouped automatically from live, upcoming, and recent CricketData.org fixtures.
        </p>
      </div>

      {loading ? (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
          {[1, 2, 3].map((i) => <div key={i} className="glass-panel h-28 animate-pulse rounded-2xl" />)}
        </div>
      ) : seriesList.length === 0 ? (
        <div className="glass-panel rounded-2xl p-8 text-center text-sm text-[#94A3B8]">
          No active series returned right now.
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
          {seriesList.map((s) => (
            <Link
              key={s.name}
              to={`/match/${s.sampleMatchId}`}
              className="glass-panel rounded-2xl p-5 hover:border-[#38BDF8]/50 transition-all hover:-translate-y-0.5 flex flex-col justify-between gap-3 group"
            >
              <div>
                <span className="font-mono-num rounded bg-[#38BDF8]/15 px-2 py-0.5 text-[10px] font-bold uppercase text-[#38BDF8]">
                  {s.format || 'Series'}
                </span>
                <h2 className="mt-2 font-heading text-base font-bold text-[#F8FAFC] group-hover:text-[#19D879] transition-colors">
                  {s.name}
                </h2>
              </div>
              <div className="flex items-center justify-between text-xs text-[#94A3B8]">
                <span>{s.count} match{s.count === 1 ? '' : 'es'}</span>
                <ArrowRight className="h-3.5 w-3.5 text-[#19D879]" aria-hidden="true" />
              </div>
            </Link>
          ))}
        </div>
      )}
    </main>
  );
}
