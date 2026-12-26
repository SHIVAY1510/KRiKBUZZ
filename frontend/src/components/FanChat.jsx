import { useEffect, useRef, useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { MessageSquare, Send, AlertCircle } from 'lucide-react';
import { Link } from 'react-router-dom';
import { matchApi } from '../services/api';

const AVATAR_COLORS = [
  'bg-[#19D879]/20 text-[#19D879] border-[#19D879]/40',
  'bg-[#38BDF8]/20 text-[#38BDF8] border-[#38BDF8]/40',
  'bg-[#FACC15]/20 text-[#FACC15] border-[#FACC15]/40',
  'bg-violet-500/20 text-violet-300 border-violet-500/40',
  'bg-rose-500/20 text-rose-300 border-rose-500/40',
];

function getInitials(name = '?') {
  return name
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase() || '')
    .join('');
}

function getAvatarClass(name = '') {
  let hash = 0;
  for (let i = 0; i < name.length; i += 1) hash = (hash * 31 + name.charCodeAt(i)) % AVATAR_COLORS.length;
  return AVATAR_COLORS[Math.abs(hash) % AVATAR_COLORS.length];
}

export default function FanChat({ matchId, messages, user, wsStatus }) {
  const [text, setText] = useState('');
  const [sending, setSending] = useState(false);
  const [error, setError] = useState('');
  const bottomRef = useRef(null);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  }, [messages.length]);

  const handleSend = async (e) => {
    e.preventDefault();
    if (!text.trim()) return;
    setError('');
    setSending(true);
    try {
      await matchApi.postChat(matchId, text.trim());
      setText('');
    } catch (err) {
      setError(err.response?.data?.detail || 'Failed to send message');
    } finally {
      setSending(false);
    }
  };

  return (
    <section aria-label="Live Fan Chat" className="glass-panel flex flex-col rounded-2xl p-5">
      <div className="flex items-center justify-between mb-3">
        <h2 className="font-heading text-base font-bold text-[#F8FAFC] flex items-center gap-2">
          <MessageSquare className="h-4 w-4 text-[#19D879]" aria-hidden="true" />
          Fan Chat
        </h2>
        <span className="inline-flex items-center gap-1.5 rounded-full bg-[#050811]/70 border border-white/10 px-2.5 py-0.5 text-[11px] font-semibold text-[#94A3B8]">
          <span
            className={`h-2 w-2 rounded-full ${wsStatus === 'connected' ? 'bg-[#19D879] animate-pulse' : 'bg-[#FACC15]'}`}
            aria-hidden="true"
          />
          {wsStatus === 'connected' ? 'Online' : 'Syncing'}
        </span>
      </div>

      <div className="pro-scroll h-64 space-y-2.5 overflow-y-auto rounded-xl border border-white/10 bg-[#050811]/80 p-3 mb-3">
        {messages.length === 0 ? (
          <div className="flex h-full items-center justify-center text-xs text-[#94A3B8]">
            No messages yet. Kick off the match chat!
          </div>
        ) : (
          <AnimatePresence initial={false}>
            {messages.map((m) => (
              <motion.div
                key={m.id}
                initial={{ opacity: 0, y: 8, scale: 0.98 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                transition={{ duration: 0.22 }}
                className="flex items-start gap-2.5"
              >
                <div
                  aria-hidden="true"
                  className={`mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-full border text-[10px] font-bold ${getAvatarClass(m.user_name)}`}
                >
                  {getInitials(m.user_name)}
                </div>
                <div className="min-w-0 flex-1 rounded-xl bg-[#0B1220] border border-white/10 px-3 py-2 text-xs">
                  <div className="flex items-center justify-between gap-2 mb-0.5">
                    <span className="font-bold text-[#F8FAFC] truncate">{m.user_name}</span>
                    <span className="font-mono-num text-[10px] text-[#94A3B8] shrink-0">
                      {m.created_at
                        ? new Date(m.created_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
                        : ''}
                    </span>
                  </div>
                  <p className="text-slate-200 break-words leading-relaxed">{m.text}</p>
                </div>
              </motion.div>
            ))}
          </AnimatePresence>
        )}
        <div ref={bottomRef} />
      </div>

      {error && (
        <div role="alert" className="mb-2.5 flex items-center gap-2 rounded-lg bg-rose-500/15 border border-rose-500/40 px-3 py-2 text-xs text-rose-200">
          <AlertCircle className="h-3.5 w-3.5 shrink-0 text-rose-400" aria-hidden="true" />
          <span>{error}</span>
        </div>
      )}

      {user ? (
        <form onSubmit={handleSend} className="flex gap-2">
          <input
            type="text"
            value={text}
            onChange={(e) => setText(e.target.value)}
            maxLength={500}
            placeholder="Say something (5 msgs / 10s)..."
            aria-label="Chat message"
            className="h-10 flex-1 rounded-xl border border-white/15 bg-[#050811] px-3.5 text-sm text-[#F8FAFC] placeholder:text-slate-500 focus:border-[#19D879] transition-colors"
          />
          <button
            type="submit"
            disabled={sending || !text.trim()}
            aria-label="Send chat message"
            className="inline-flex h-10 w-10 items-center justify-center rounded-xl bg-[#19D879] text-[#050811] font-bold hover:bg-[#3ee893] disabled:opacity-50 transition cursor-pointer"
          >
            <Send className="h-4 w-4" aria-hidden="true" />
          </button>
        </form>
      ) : (
        <div className="rounded-xl border border-white/10 bg-[#050811]/75 px-3.5 py-2.5 text-xs text-[#94A3B8] text-center">
          <Link to="/login" className="font-bold text-[#19D879] hover:underline">
            Log in
          </Link>{' '}
          to join fan chat (AI moderated).
        </div>
      )}
    </section>
  );
}
