import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { motion } from 'framer-motion';
import { Target, CheckCircle2, AlertCircle, Calendar, Lock, Trophy } from 'lucide-react';
import { matchApi } from '../services/api';

export default function PredictionsPage({ user }) {
  const [matches, setMatches] = useState([]);
  const [myWinnerPreds, setMyWinnerPreds] = useState([]);
  const [loading, setLoading] = useState(true);
  const [submittingId, setSubmittingId] = useState('');
  const [feedback, setFeedback] = useState({});

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const [liveRes, upRes] = await Promise.all([matchApi.live(), matchApi.upcoming()]);
      const openMatches = [...(liveRes.matches || []), ...(upRes.matches || [])].filter(
        (m) => (m.teams || []).length >= 2 && !/tbc/i.test(m.teams[0]) && !/tbc/i.test(m.teams[1])
      );
      setMatches(openMatches);

      if (user) {
        const mine = await matchApi.myAllPredictions();
        setMyWinnerPreds(mine.match_winner || []);
      } else {
        setMyWinnerPreds([]);
      }
    } catch {
      setMatches([]);
    } finally {
      setLoading(false);
    }
  }, [user]);

  useEffect(() => {
    load();
  }, [load]);

  const handlePredict = async (matchId, team) => {
    setSubmittingId(matchId);
    setFeedback((prev) => ({ ...prev, [matchId]: null }));
    try {
      await matchApi.predictWinner(matchId, team);
      setFeedback((prev) => ({
        ...prev,
        [matchId]: { type: 'ok', text: `Locked winner: ${team}` },
      }));
      await load();
    } catch (err) {
      setFeedback((prev) => ({
        ...prev,
        [matchId]: { type: 'err', text: err.response?.data?.detail || 'Could not submit prediction' },
      }));
    } finally {
      setSubmittingId('');
    }
  };

  const predByMatch = new Map(myWinnerPreds.map((p) => [p.match_id, p]));

  return (
    <main className="mx-auto max-w-6xl px-4 py-7 sm:px-6 space-y-7">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/10 pb-4">
        <div>
          <h1 className="font-heading text-2xl sm:text-3xl font-bold text-[#F8FAFC] flex items-center gap-2.5">
            <Target className="h-6 w-6 text-[#19D879]" aria-hidden="true" />
            Match Predictions
          </h1>
          <p className="text-xs sm:text-sm text-[#94A3B8] mt-1">
            Predict the winner of real upcoming &amp; live cricket matches. One locked prediction per match.
          </p>
        </div>

        <Link
          to="/leaderboard"
          className="inline-flex h-10 items-center gap-2 rounded-xl border border-[#FACC15]/40 bg-[#FACC15]/10 px-4 text-xs font-bold text-[#FACC15] hover:bg-[#FACC15]/20 transition-colors"
        >
          <Trophy className="h-4 w-4" aria-hidden="true" />
          View Leaderboard
        </Link>
      </div>

      {!user && (
        <div className="glass-panel rounded-2xl p-4 flex flex-wrap items-center justify-between gap-3 text-sm text-slate-200">
          <span>Sign in to lock your match winner predictions and earn leaderboard points.</span>
          <div className="flex gap-2">
            <Link to="/login" className="rounded-xl border border-white/15 px-3.5 py-2 text-xs font-semibold hover:border-white/35">
              Login
            </Link>
            <Link to="/signup" className="rounded-xl bg-[#19D879] px-3.5 py-2 text-xs font-bold text-[#050811] hover:bg-[#3ee893]">
              Sign Up
            </Link>
          </div>
        </div>
      )}

      <section aria-label="Open Match Winner Predictions" className="space-y-4">
        <h2 className="font-heading text-base font-bold uppercase tracking-wider text-[#94A3B8]">
          Open Fixtures ({matches.length})
        </h2>

        {loading ? (
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            {[1, 2].map((i) => (
              <div key={i} className="glass-panel h-44 animate-pulse rounded-2xl" />
            ))}
          </div>
        ) : matches.length === 0 ? (
          <div className="glass-panel rounded-2xl p-8 text-center text-sm text-[#94A3B8]">
            No confirmed upcoming or live fixtures are open for winner prediction right now. Check back soon!
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-5 md:grid-cols-2">
            {matches.map((m) => {
              const existing = predByMatch.get(m.id);
              const fb = feedback[m.id];
              return (
                <article key={m.id} className="glass-panel rounded-2xl p-5 space-y-4">
                  <div>
                    <div className="flex items-center justify-between gap-2 mb-2">
                      <span className="rounded-full bg-[#38BDF8]/15 border border-[#38BDF8]/40 px-2.5 py-0.5 text-[10px] font-black uppercase text-[#38BDF8]">
                        {m.category === 'live' ? 'REAL LIVE' : 'UPCOMING'}
                      </span>
                      <span className="font-mono-num text-[11px] uppercase text-[#94A3B8]">{m.match_type}</span>
                    </div>
                    <h3 className="font-heading text-base font-bold text-[#F8FAFC]">{m.name}</h3>
                    {m.date_time_ist && (
                      <p className="mt-1 inline-flex items-center gap-1 text-xs text-[#94A3B8]">
                        <Calendar className="h-3 w-3" aria-hidden="true" />
                        {m.date_time_ist}
                      </p>
                    )}
                  </div>

                  {existing ? (
                    <div className="rounded-xl border border-[#19D879]/40 bg-[#19D879]/15 px-4 py-3 text-xs text-emerald-100 flex items-center gap-2.5">
                      <Lock className="h-4 w-4 shrink-0 text-[#19D879]" aria-hidden="true" />
                      <span>
                        Locked winner: <strong>{existing.predicted_winner}</strong>
                        {existing.is_scored ? ` • +${existing.points_awarded} pts` : ' • Pending result'}
                      </span>
                    </div>
                  ) : (
                    <div className="grid grid-cols-2 gap-2.5">
                      {m.teams.slice(0, 2).map((team) => (
                        <motion.button
                          key={team}
                          type="button"
                          disabled={!user || submittingId === m.id}
                          whileHover={user ? { y: -3, scale: 1.02 } : {}}
                          whileTap={user ? { scale: 0.98 } : {}}
                          onClick={() => handlePredict(m.id, team)}
                          className="min-h-[48px] rounded-xl border border-white/15 bg-[#050811]/80 px-3 py-2 text-xs font-bold text-[#F8FAFC] hover:border-[#19D879] hover:bg-[#19D879]/15 hover:text-[#19D879] disabled:opacity-50 disabled:cursor-not-allowed transition-colors cursor-pointer"
                        >
                          {submittingId === m.id ? 'Locking...' : team}
                        </motion.button>
                      ))}
                    </div>
                  )}

                  {fb && (
                    <div
                      role={fb.type === 'err' ? 'alert' : 'status'}
                      className={`flex items-center gap-2 rounded-lg px-3 py-2 text-xs border ${
                        fb.type === 'err'
                          ? 'bg-rose-500/15 border-rose-500/40 text-rose-200'
                          : 'bg-[#19D879]/15 border-[#19D879]/40 text-emerald-200'
                      }`}
                    >
                      {fb.type === 'err' ? (
                        <AlertCircle className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                      ) : (
                        <CheckCircle2 className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                      )}
                      <span>{fb.text}</span>
                    </div>
                  )}
                </article>
              );
            })}
          </div>
        )}
      </section>

      {user && myWinnerPreds.length > 0 && (
        <section aria-label="My Predictions History" className="glass-panel rounded-2xl p-5 space-y-3">
          <h2 className="font-heading text-base font-bold text-[#F8FAFC]">My Prediction History</h2>
          <div className="space-y-2">
            {myWinnerPreds.map((p) => (
              <div
                key={p.id}
                className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-[#050811]/75 border border-white/10 px-4 py-2.5 text-xs"
              >
                <div>
                  <p className="font-semibold text-[#F8FAFC]">{p.match_name}</p>
                  <p className="text-[#94A3B8]">
                    Pick: <strong className="text-[#19D879]">{p.predicted_winner}</strong>
                  </p>
                </div>
                <span className="font-mono-num text-[#38BDF8]">
                  {p.is_scored ? `+${p.points_awarded} pts` : 'Pending result'}
                </span>
              </div>
            ))}
          </div>
        </section>
      )}
    </main>
  );
}
