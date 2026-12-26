import { useEffect, useMemo, useState } from 'react';
import { ClipboardList } from 'lucide-react';

export default function Scorecard({ balls, currentInnings = 1, battingTeam, bowlingTeam }) {
  const [view, setView] = useState('batting');
  const [selectedInning, setSelectedInning] = useState(currentInnings);

  const inningsMap = useMemo(() => {
    const map = new Map();
    for (const b of balls) {
      const innNum = b.score?.innings ?? b.innings ?? 1;
      if (!map.has(innNum)) map.set(innNum, []);
      map.get(innNum).push(b);
    }
    return map;
  }, [balls]);

  const availableInnings = useMemo(
    () => Array.from(inningsMap.keys()).sort((a, b) => a - b),
    [inningsMap]
  );

  useEffect(() => {
    if (!availableInnings.includes(selectedInning)) {
      setSelectedInning(availableInnings[availableInnings.length - 1] ?? currentInnings);
    }
  }, [availableInnings, currentInnings, selectedInning]);

  const { batters, bowlers, extrasBreakdown, totalRuns, totalWickets, totalOvers } = useMemo(() => {
    const rawInnBalls = inningsMap.get(selectedInning) || [];
    // Only use contiguous deliveries from the latest run of selectedInning
    const inningsBalls = [];
    for (let i = rawInnBalls.length - 1; i >= 0; i -= 1) {
      const b = rawInnBalls[i];
      if (inningsBalls.length > 0 && (b.score?.runs ?? 0) > (inningsBalls[0].score?.runs ?? 0)) {
        break;
      }
      inningsBalls.unshift(b);
    }

    const batMap = new Map();
    const bowlMap = new Map();
    const overMap = new Map();
    const extras = { b: 0, lb: 0, w: 0, nb: 0, total: 0 };
    let tRuns = 0;
    let tWkts = 0;
    let tLegal = 0;

    for (const b of inningsBalls) {
      tRuns += b.total_runs || 0;
      if (b.is_wicket) tWkts += 1;
      if (b.is_legal) tLegal += 1;
      extras.total += b.extras || 0;
      if (b.extra_type === 'bye') extras.b += b.extras || 0;
      else if (b.extra_type === 'leg-bye') extras.lb += b.extras || 0;
      else if (b.extra_type === 'wide') extras.w += b.extras || 0;
      else if (b.extra_type === 'no-ball') extras.nb += b.extras || 0;

      if (!batMap.has(b.batsman)) {
        batMap.set(b.batsman, {
          name: b.batsman,
          runs: 0,
          balls: 0,
          fours: 0,
          sixes: 0,
          dismissal: 'not out',
        });
      }
      const bat = batMap.get(b.batsman);
      bat.runs += b.runs_off_bat || 0;
      if (b.extra_type !== 'wide') bat.balls += 1;
      if (b.runs_off_bat === 4) bat.fours += 1;
      if (b.runs_off_bat === 6) bat.sixes += 1;
      if (b.is_wicket) bat.dismissal = `${b.wicket_type || 'out'} b ${b.bowler}`;

      if (!bowlMap.has(b.bowler)) {
        bowlMap.set(b.bowler, {
          name: b.bowler,
          legalBalls: 0,
          maidens: 0,
          runs: 0,
          wickets: 0,
          wides: 0,
          no_balls: 0,
        });
      }
      const bw = bowlMap.get(b.bowler);
      if (b.extra_type !== 'bye' && b.extra_type !== 'leg-bye') {
        bw.runs += b.total_runs || 0;
      }
      if (b.extra_type === 'wide') bw.wides += 1;
      else if (b.extra_type === 'no-ball') bw.no_balls += 1;
      if (b.is_legal) bw.legalBalls += 1;
      if (b.is_wicket && b.wicket_type !== 'run out') bw.wickets += 1;

      const ovKey = `${b.bowler}__${b.over}`;
      if (!overMap.has(ovKey)) overMap.set(ovKey, { bowler: b.bowler, legal: 0, charged: 0 });
      const ov = overMap.get(ovKey);
      if (b.is_legal) ov.legal += 1;
      if (b.extra_type !== 'bye' && b.extra_type !== 'leg-bye') ov.charged += b.total_runs || 0;
    }

    for (const ov of overMap.values()) {
      if (ov.legal === 6 && ov.charged === 0 && bowlMap.has(ov.bowler)) {
        bowlMap.get(ov.bowler).maidens += 1;
      }
    }

    const batterRows = Array.from(batMap.values()).map((r) => ({
      ...r,
      sr: r.balls > 0 ? ((r.runs / r.balls) * 100).toFixed(1) : '0.0',
    }));

    const bowlerRows = Array.from(bowlMap.values()).map((r) => ({
      ...r,
      overs: `${Math.floor(r.legalBalls / 6)}.${r.legalBalls % 6}`,
      econ: r.legalBalls > 0 ? ((r.runs / r.legalBalls) * 6).toFixed(2) : '0.00',
    }));

    return {
      batters: batterRows,
      bowlers: bowlerRows,
      extrasBreakdown: extras,
      totalRuns: tRuns,
      totalWickets: tWkts,
      totalOvers: `${Math.floor(tLegal / 6)}.${tLegal % 6}`,
    };
  }, [inningsMap, selectedInning]);

  return (
    <section aria-label="Full Scorecard" className="cb-card rounded-2xl overflow-hidden">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-800 px-5 py-3.5">
        <div className="flex flex-wrap items-center gap-2">
          <h2 className="font-heading text-base font-bold text-[#F8FAFC] flex items-center gap-2">
            <ClipboardList className="h-4 w-4 text-[#38BDF8]" aria-hidden="true" />
            Scorecard
          </h2>
          {availableInnings.length > 1 && (
            <div className="flex gap-1" role="tablist" aria-label="Innings selector">
              {availableInnings.map((innNum) => (
                <button
                  key={innNum}
                  type="button"
                  role="tab"
                  aria-selected={selectedInning === innNum}
                  onClick={() => setSelectedInning(innNum)}
                  className={`rounded-md px-2 py-0.5 text-[11px] font-bold transition-colors cursor-pointer ${
                    selectedInning === innNum
                      ? 'bg-[#20D675]/20 text-[#20D675] border border-[#20D675]/40'
                      : 'bg-[#070B14] text-[#94A3B8] border border-slate-800 hover:text-[#F8FAFC]'
                  }`}
                >
                  Inn {innNum}
                </button>
              ))}
            </div>
          )}
        </div>

        <div className="flex rounded-lg bg-[#070B14] border border-slate-800 p-0.5" role="tablist" aria-label="Scorecard tabs">
          <button
            type="button"
            role="tab"
            aria-selected={view === 'batting'}
            onClick={() => setView('batting')}
            className={`rounded-md px-3 py-1 text-xs font-semibold transition-colors cursor-pointer ${
              view === 'batting' ? 'bg-[#182235] text-[#20D675]' : 'text-[#94A3B8] hover:text-[#F8FAFC]'
            }`}
          >
            Batting{selectedInning === currentInnings && battingTeam ? ` (${battingTeam})` : ''}
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={view === 'bowling'}
            onClick={() => setView('bowling')}
            className={`rounded-md px-3 py-1 text-xs font-semibold transition-colors cursor-pointer ${
              view === 'bowling' ? 'bg-[#182235] text-[#38BDF8]' : 'text-[#94A3B8] hover:text-[#F8FAFC]'
            }`}
          >
            Bowling{selectedInning === currentInnings && bowlingTeam ? ` (${bowlingTeam})` : ''}
          </button>
        </div>
      </div>

      {view === 'batting' ? (
        batters.length === 0 ? (
          <div className="p-6 text-center text-xs text-[#94A3B8]">No batting data recorded yet.</div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs sm:text-sm">
              <thead className="bg-[#182235]/60 text-[11px] uppercase tracking-wider text-[#94A3B8]">
                <tr>
                  <th className="px-4 py-2.5 font-semibold">Batter</th>
                  <th className="px-3 py-2.5 font-semibold text-right">R</th>
                  <th className="px-3 py-2.5 font-semibold text-right">B</th>
                  <th className="px-3 py-2.5 font-semibold text-right">4s</th>
                  <th className="px-3 py-2.5 font-semibold text-right">6s</th>
                  <th className="px-4 py-2.5 font-semibold text-right">SR</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/70">
                {batters.map((b) => (
                  <tr key={b.name} className="hover:bg-[#182235]/35 transition-colors">
                    <td className="px-4 py-2.5">
                      <p className="font-semibold text-[#F8FAFC]">{b.name}</p>
                      <p className={`text-[11px] ${b.dismissal === 'not out' ? 'text-[#20D675]' : 'text-[#94A3B8]'}`}>
                        {b.dismissal}
                      </p>
                    </td>
                    <td className="font-mono-num px-3 py-2.5 text-right font-bold text-[#F8FAFC]">{b.runs}</td>
                    <td className="font-mono-num px-3 py-2.5 text-right text-[#94A3B8]">{b.balls}</td>
                    <td className="font-mono-num px-3 py-2.5 text-right text-[#94A3B8]">{b.fours}</td>
                    <td className="font-mono-num px-3 py-2.5 text-right text-[#94A3B8]">{b.sixes}</td>
                    <td className="font-mono-num px-4 py-2.5 text-right text-[#38BDF8]">{b.sr}</td>
                  </tr>
                ))}
              </tbody>
              <tfoot className="bg-[#070B14]/60 text-xs text-[#94A3B8] border-t border-slate-800">
                <tr>
                  <td className="px-4 py-2" colSpan={6}>
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span>
                        Extras: <span className="font-mono-num font-semibold text-[#F8FAFC]">{extrasBreakdown.total}</span>
                        <span className="ml-1.5 text-[11px]">
                          (b {extrasBreakdown.b}, lb {extrasBreakdown.lb}, w {extrasBreakdown.w}, nb {extrasBreakdown.nb})
                        </span>
                      </span>
                      <span className="font-mono-num font-bold text-[#20D675]">
                        Total: {totalRuns}/{totalWickets} ({totalOvers} ov)
                      </span>
                    </div>
                  </td>
                </tr>
              </tfoot>
            </table>
          </div>
        )
      ) : bowlers.length === 0 ? (
        <div className="p-6 text-center text-xs text-[#94A3B8]">No bowling data recorded yet.</div>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs sm:text-sm">
            <thead className="bg-[#182235]/60 text-[11px] uppercase tracking-wider text-[#94A3B8]">
              <tr>
                <th className="px-4 py-2.5 font-semibold">Bowler</th>
                <th className="px-2.5 py-2.5 font-semibold text-right">O</th>
                <th className="px-2.5 py-2.5 font-semibold text-right">M</th>
                <th className="px-2.5 py-2.5 font-semibold text-right">R</th>
                <th className="px-2.5 py-2.5 font-semibold text-right">W</th>
                <th className="px-2.5 py-2.5 font-semibold text-right">Wd</th>
                <th className="px-2.5 py-2.5 font-semibold text-right">NB</th>
                <th className="px-4 py-2.5 font-semibold text-right">Econ</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/70">
              {bowlers.map((bw) => (
                <tr key={bw.name} className="hover:bg-[#182235]/35 transition-colors">
                  <td className="px-4 py-2.5 font-semibold text-[#F8FAFC]">{bw.name}</td>
                  <td className="font-mono-num px-2.5 py-2.5 text-right text-[#94A3B8]">{bw.overs}</td>
                  <td className="font-mono-num px-2.5 py-2.5 text-right text-[#94A3B8]">{bw.maidens}</td>
                  <td className="font-mono-num px-2.5 py-2.5 text-right text-[#94A3B8]">{bw.runs}</td>
                  <td className="font-mono-num px-2.5 py-2.5 text-right font-bold text-[#20D675]">{bw.wickets}</td>
                  <td className="font-mono-num px-2.5 py-2.5 text-right text-[#94A3B8]">{bw.wides}</td>
                  <td className="font-mono-num px-2.5 py-2.5 text-right text-[#94A3B8]">{bw.no_balls}</td>
                  <td className="font-mono-num px-4 py-2.5 text-right text-[#38BDF8]">{bw.econ}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}
