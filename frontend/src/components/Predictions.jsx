import { useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { Target, Lock, CheckCircle2, AlertCircle, Clock, Zap } from 'lucide-react';
import { Link } from 'react-router-dom';
import { matchApi } from '../services/api';

const BUCKETS = [
  { id: '0-5', label: '0-5', hint: 'Tight Over', desc: 'Bowlers dominate' },
  { id: '6-10', label: '6-10', hint: 'Steady', desc: 'Balanced tempo' },
  { id: '11+', label: '11+', hint: 'Big Over', desc: 'Boundary blitz' },
];

export default function Predictions({ matchId, match, user, predictions, onPredicted }) {
  const [selectedBucket, setSelectedBucket] = useState('6-10');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  if (!match) return null;

  const nextOver = Math.min(20, (match.current_over || 1) + 1);
  const currentInnings = match.current_innings || 1;
  const oversParts = String(match.overs || '0.0').split('.');
  const ballsInCurrentOver = parseInt(oversParts[1] || '0', 10);
  const ballsUntilLock = Math.max(0, 6 - ballsInCurrentOver);

  const alreadyPredicted = predictions.find(
    (p) => p.innings === currentInnings && p.over === nextOver
  );

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setSuccess('');
    setSubmitting(true);
    try {
      await matchApi.predict(matchId, {
        innings: currentInnings,
        over: nextOver,
        bucket: selectedBucket,
      });
      setSuccess(`Locked ${selectedBucket} runs for Over ${nextOver}!`);
      onPredicted();
    } catch (err) {
      setError(err.response?.data?.detail || 'Could not submit prediction');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <section id="predictions" aria-label="3D Over Predictions" className="glass-panel rounded-2xl p-5 scroll-mt-20">
      <div className="flex items-center justify-between gap-2 mb-3">
        <h2 className="font-heading text-base font-bold text-[#F8FAFC] flex items-center gap-2">
          <Target className="h-4 w-4 text-[#19D879]" aria-hidden="true" />
          3D Over Prediction
        </h2>
        <span className="inline-flex items-center gap-1 rounded-full bg-[#38BDF8]/15 border border-[#38BDF8]/30 px-2.5 py-0.5 text-[11px] font-semibold text-[#38BDF8]">
          <Clock className="h-3 w-3" aria-hidden="true" />
          Over {nextOver} &bull; {ballsUntilLock}b left
        </span>
      </div>

      {!user ? (
        <div className="cb-card-secondary rounded-xl p-4 text-xs text-[#94A3B8]">
          <Link to="/login" className="font-bold text-[#19D879] hover:underline">
            Log in
          </Link>{' '}
          to predict runs for Over {nextOver} (+10 pts exact, +3 pts adjacent).
        </div>
      ) : (
        <AnimatePresence mode="wait">
          {alreadyPredicted ? (
            <motion.div
              key="locked"
              initial={{ opacity: 0, scale: 0.94, y: 6 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0 }}
              className="rounded-xl border border-[#19D879]/45 bg-[#19D879]/15 p-4 text-xs text-emerald-100 flex items-center gap-3 glow-border-green"
            >
              <Lock className="h-5 w-5 shrink-0 text-[#19D879]" aria-hidden="true" />
              <div>
                <p className="font-bold text-white text-sm">
                  Locked: {alreadyPredicted.bucket} runs
                </p>
                <p className="text-emerald-200/80 mt-0.5">
                  Over {nextOver} &bull; Auto-scored on completion.
                </p>
              </div>
            </motion.div>
          ) : (
            <motion.form
              key="form"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              onSubmit={handleSubmit}
              className="space-y-3.5"
            >
              <p className="text-xs text-[#94A3B8]">
                Predict total runs in Over {nextOver}. Exact: <strong className="text-[#19D879]">+10</strong> &bull; Adjacent: <strong className="text-[#FACC15]">+3</strong>
              </p>

              <div className="perspective-stage grid grid-cols-3 gap-2.5" role="radiogroup" aria-label="Runs bucket">
                {BUCKETS.map((b) => {
                  const active = selectedBucket === b.id;
                  return (
                    <motion.button
                      key={b.id}
                      type="button"
                      role="radio"
                      aria-checked={active}
                      onClick={() => setSelectedBucket(b.id)}
                      whileHover={{ y: -5, scale: 1.04 }}
                      whileTap={{ scale: 0.97 }}
                      transition={{ type: 'spring', stiffness: 360, damping: 22 }}
                      className={`min-h-[72px] rounded-xl border p-2.5 cursor-pointer flex flex-col items-center justify-center text-center transition-colors ${
                        active
                          ? 'border-[#19D879] bg-[#19D879]/20 text-[#19D879] shadow-lg shadow-[#19D879]/25'
                          : 'border-white/15 bg-[#050811]/75 text-[#F8FAFC] hover:border-[#19D879]/50 hover:shadow-md hover:shadow-[#19D879]/15'
                      }`}
                    >
                      <span className="font-mono-num text-base font-black">{b.label}</span>
                      <span className="text-[10px] font-semibold mt-0.5">{b.hint}</span>
                    </motion.button>
                  );
                })}
              </div>

              {error && (
                <motion.div
                  role="alert"
                  initial={{ opacity: 0, y: -4 }}
                  animate={{ opacity: 1, y: 0 }}
                  className="flex items-center gap-2 rounded-lg bg-rose-500/15 border border-rose-500/40 px-3 py-2 text-xs text-rose-200"
                >
                  <AlertCircle className="h-3.5 w-3.5 shrink-0 text-rose-400" aria-hidden="true" />
                  <span>{error}</span>
                </motion.div>
              )}
              {success && (
                <motion.div
                  role="status"
                  initial={{ opacity: 0, scale: 0.95 }}
                  animate={{ opacity: 1, scale: 1 }}
                  className="flex items-center gap-2 rounded-lg bg-[#19D879]/15 border border-[#19D879]/40 px-3 py-2 text-xs text-emerald-200"
                >
                  <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-[#19D879]" aria-hidden="true" />
                  <span>{success}</span>
                </motion.div>
              )}

              <motion.button
                type="submit"
                disabled={submitting}
                whileHover={{ scale: 1.01 }}
                whileTap={{ scale: 0.98 }}
                className="inline-flex h-11 w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-[#19D879] to-[#22c55e] text-sm font-black uppercase tracking-wide text-[#050811] hover:brightness-110 disabled:opacity-50 transition cursor-pointer shadow-lg shadow-[#19D879]/25"
              >
                <Zap className="h-4 w-4 fill-current" aria-hidden="true" />
                {submitting ? 'Locking in...' : `Lock Over ${nextOver} Prediction`}
              </motion.button>
            </motion.form>
          )}
        </AnimatePresence>
      )}

      {user && predictions.length > 0 && (
        <div className="mt-4 border-t border-white/10 pt-3.5">
          <h3 className="text-[10px] font-bold uppercase tracking-widest text-[#94A3B8] mb-2">
            Previous Predictions
          </h3>
          <div className="pro-scroll max-h-40 space-y-1.5 overflow-y-auto pr-1">
            {predictions.map((p) => (
              <div
                key={p.id}
                className="flex items-center justify-between rounded-lg bg-[#050811]/75 border border-white/10 px-3 py-2 text-xs"
              >
                <span className="text-[#94A3B8]">
                  Inn {p.innings} &bull; Ov {p.over}: <strong className="font-mono-num text-white">{p.bucket}</strong>
                </span>
                {p.is_scored ? (
                  <span
                    className={`font-mono-num font-bold ${
                      p.points_awarded === 10
                        ? 'text-[#19D879]'
                        : p.points_awarded === 3
                        ? 'text-[#FACC15]'
                        : 'text-[#94A3B8]'
                    }`}
                  >
                    {p.actual_runs}r &bull; +{p.points_awarded} pts
                  </span>
                ) : (
                  <span className="text-[#38BDF8]">Pending</span>
                )}
              </div>
            ))}
          </div>
        </div>
      )}
    </section>
  );
}
