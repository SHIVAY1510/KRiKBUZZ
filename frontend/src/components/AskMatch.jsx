import { Suspense, lazy, useEffect, useMemo, useRef, useState } from 'react';
import { Bot, Send, TrendingUp, Award, Crosshair, Mic, MicOff } from 'lucide-react';
import { matchApi } from '../services/api';
import WebGLGuard from './three/WebGLGuard';

const AIOrbScene = lazy(() => import('./three/AIOrbScene'));

const QUICK_QUESTIONS = [
  'Who is the top scorer?',
  'What is the current run rate?',
  'Who has the most wickets?',
];

function OrbFallback() {
  return (
    <div className="flex h-full w-full items-center justify-center">
      <div className="h-20 w-20 rounded-full bg-gradient-to-br from-[#19D879] to-[#38BDF8] opacity-80 blur-[1px] shadow-2xl shadow-[#19D879]/40 animate-pulse" />
    </div>
  );
}

export default function AskMatch({ matchId, match, balls = [] }) {
  const [question, setQuestion] = useState('');
  const [history, setHistory] = useState([]);
  const [loading, setLoading] = useState(false);
  const [listening, setListening] = useState(false);
  const nextIdRef = useRef(1);
  const bottomRef = useRef(null);

  const SpeechRecognition =
    typeof window !== 'undefined' && (window.SpeechRecognition || window.webkitSpeechRecognition);

  const startVoiceAsk = () => {
    if (!SpeechRecognition || listening) return;
    try {
      const recog = new SpeechRecognition();
      recog.lang = 'en-IN';
      recog.interimResults = false;
      recog.maxAlternatives = 1;
      setListening(true);
      recog.onresult = (event) => {
        const transcript = event.results?.[0]?.[0]?.transcript || '';
        if (transcript.trim()) ask(transcript.trim());
      };
      recog.onerror = () => setListening(false);
      recog.onend = () => setListening(false);
      recog.start();
    } catch {
      setListening(false);
    }
  };

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  }, [history.length, loading]);

  const insights = useMemo(() => {
    const innings = match?.current_innings ?? 1;
    const inningsBalls = [];
    for (let i = balls.length - 1; i >= 0; i -= 1) {
      const b = balls[i];
      if ((b.score?.innings ?? b.innings) !== innings) break;
      if (inningsBalls.length > 0 && (b.score?.runs ?? 0) > (inningsBalls[0].score?.runs ?? 0)) {
        break;
      }
      inningsBalls.unshift(b);
    }

    const bat = new Map();
    const bowl = new Map();
    for (const b of inningsBalls) {
      bat.set(b.batsman, (bat.get(b.batsman) || 0) + (b.runs_off_bat || 0));
      if (!bowl.has(b.bowler)) bowl.set(b.bowler, { w: 0, r: 0 });
      const bw = bowl.get(b.bowler);
      bw.r += b.total_runs || 0;
      if (b.is_wicket) bw.w += 1;
    }

    const topScorer = Array.from(bat.entries()).sort((a, b) => b[1] - a[1])[0] || null;
    const topBowler =
      Array.from(bowl.entries()).sort((a, b) => b[1].w - a[1].w || a[1].r - b[1].r)[0] || null;

    return { topScorer, topBowler };
  }, [balls, match?.current_innings]);

  const ask = async (qText) => {
    const trimmed = qText.trim();
    if (!trimmed || loading) return;
    setQuestion('');
    setLoading(true);
    const userId = `u-${nextIdRef.current++}`;
    setHistory((prev) => [...prev, { id: userId, role: 'user', text: trimmed }]);
    try {
      const res = await matchApi.ask(matchId, trimmed);
      const aiId = `a-${nextIdRef.current++}`;
      setHistory((prev) => [...prev, { id: aiId, role: 'ai', text: res.answer }]);
    } catch (err) {
      const aiId = `a-${nextIdRef.current++}`;
      setHistory((prev) => [
        ...prev,
        { id: aiId, role: 'ai', text: err.response?.data?.detail || 'Unable to query match data right now.' },
      ]);
    } finally {
      setLoading(false);
    }
  };

  return (
    <section id="ai-centre" aria-label="AI Match Centre" className="glass-panel rounded-2xl p-5 scroll-mt-20">
      <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
        <h2 className="font-heading text-base font-bold text-[#F8FAFC] flex items-center gap-2">
          <Bot className="h-4 w-4 text-[#38BDF8]" aria-hidden="true" />
          AI Match Centre
        </h2>
        <span className="rounded-full bg-[#19D879]/15 border border-[#19D879]/35 px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wider text-[#19D879]">
          3D Orb &bull; Grounded
        </span>
      </div>

      {/* 3D AI Orb + Live Stats */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-12 items-center mb-4">
        <div className="sm:col-span-4 h-36 rounded-2xl bg-[#050811]/80 border border-white/10 overflow-hidden relative">
          <WebGLGuard fallback={<OrbFallback />}>
            <Suspense fallback={<OrbFallback />}>
              <AIOrbScene thinking={loading} />
            </Suspense>
          </WebGLGuard>
          <span className="pointer-events-none absolute bottom-2 left-0 right-0 text-center text-[10px] font-bold uppercase tracking-widest text-[#38BDF8]/80">
            {loading ? 'Analyzing...' : 'AI Online'}
          </span>
        </div>

        <div className="sm:col-span-8 grid grid-cols-1 sm:grid-cols-3 gap-2.5">
          <div className="cb-card-secondary rounded-xl px-3 py-3">
            <span className="flex items-center gap-1 text-[10px] font-semibold uppercase tracking-wider text-[#94A3B8]">
              <Award className="h-3 w-3 text-[#19D879]" aria-hidden="true" /> Top Scorer
            </span>
            <p className="mt-1 text-xs font-bold text-[#F8FAFC] truncate">
              {insights.topScorer ? `${insights.topScorer[0]} (${insights.topScorer[1]})` : 'No data'}
            </p>
          </div>
          <div className="cb-card-secondary rounded-xl px-3 py-3">
            <span className="flex items-center gap-1 text-[10px] font-semibold uppercase tracking-wider text-[#94A3B8]">
              <TrendingUp className="h-3 w-3 text-[#38BDF8]" aria-hidden="true" /> Current RR
            </span>
            <p className="mt-1 font-mono-num text-sm font-black text-[#19D879]">
              {match ? match.run_rate.toFixed(2) : '0.00'}
            </p>
          </div>
          <div className="cb-card-secondary rounded-xl px-3 py-3">
            <span className="flex items-center gap-1 text-[10px] font-semibold uppercase tracking-wider text-[#94A3B8]">
              <Crosshair className="h-3 w-3 text-rose-400" aria-hidden="true" /> Best Bowler
            </span>
            <p className="mt-1 text-xs font-bold text-[#F8FAFC] truncate">
              {insights.topBowler
                ? `${insights.topBowler[0]} (${insights.topBowler[1].w}/${insights.topBowler[1].r})`
                : 'No data'}
            </p>
          </div>
        </div>
      </div>

      <div className="flex flex-wrap gap-1.5 mb-3">
        {QUICK_QUESTIONS.map((q) => (
          <button
            key={q}
            type="button"
            onClick={() => ask(q)}
            className="rounded-lg border border-white/15 bg-[#050811]/75 px-2.5 py-1.5 text-[11px] font-medium text-[#94A3B8] hover:border-[#38BDF8]/50 hover:text-[#38BDF8] transition-colors cursor-pointer"
          >
            {q}
          </button>
        ))}
      </div>

      <div className="pro-scroll h-44 space-y-2.5 overflow-y-auto rounded-xl border border-white/10 bg-[#050811]/80 p-3 mb-3">
        {history.length === 0 ? (
          <div className="flex h-full items-center justify-center text-center text-xs text-[#94A3B8] px-4">
            Ask anything about the match score, top scorer, bowlers, or recent overs. Grounded in stored match data.
          </div>
        ) : (
          history.map((item) => (
            <div
              key={item.id}
              className={`rounded-xl px-3 py-2 text-xs leading-relaxed ${
                item.role === 'user'
                  ? 'ml-8 bg-[#0B1220] border border-white/15 text-[#F8FAFC]'
                  : 'mr-8 bg-[#19D879]/10 border border-[#19D879]/30 text-[#F8FAFC]'
              }`}
            >
              <span className="block text-[10px] font-bold uppercase tracking-wider text-[#94A3B8] mb-0.5">
                {item.role === 'user' ? 'You' : 'Krikbuzz AI'}
              </span>
              {item.text}
            </div>
          ))
        )}
        {loading && <div className="text-xs text-[#38BDF8] animate-pulse px-2">Querying live database...</div>}
        <div ref={bottomRef} />
      </div>

      <form
        onSubmit={(e) => {
          e.preventDefault();
          ask(question);
        }}
        className="flex gap-2"
      >
        <input
          type="text"
          value={question}
          onChange={(e) => setQuestion(e.target.value)}
          maxLength={400}
          placeholder="Ask the match..."
          aria-label="Ask a question about the match"
          className="h-10 flex-1 rounded-xl border border-white/15 bg-[#050811] px-3.5 text-sm text-[#F8FAFC] placeholder:text-slate-500 focus:border-[#38BDF8] transition-colors"
        />
        {SpeechRecognition && (
          <button
            type="button"
            onClick={startVoiceAsk}
            disabled={loading}
            aria-label={listening ? 'Listening for question' : 'Ask using voice'}
            title="Voice Ask the Match"
            className={`inline-flex h-10 w-10 items-center justify-center rounded-xl border transition cursor-pointer ${
              listening
                ? 'border-rose-400 bg-rose-500/20 text-rose-300 animate-pulse'
                : 'border-white/15 bg-[#050811] text-[#19D879] hover:border-[#19D879]'
            }`}
          >
            {listening ? <MicOff className="h-4 w-4" aria-hidden="true" /> : <Mic className="h-4 w-4" aria-hidden="true" />}
          </button>
        )}
        <button
          type="submit"
          disabled={loading || !question.trim()}
          aria-label="Ask match AI"
          className="inline-flex h-10 w-10 items-center justify-center rounded-xl bg-gradient-to-br from-[#38BDF8] to-[#0ea5e9] text-[#050811] font-bold hover:brightness-110 disabled:opacity-50 transition cursor-pointer"
        >
          <Send className="h-4 w-4" aria-hidden="true" />
        </button>
      </form>
    </section>
  );
}
