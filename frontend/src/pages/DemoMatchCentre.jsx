import { useCallback, useEffect, useRef, useState } from 'react';
import { AlertCircle, Sparkles, Target, MessageSquare, Bot, Award } from 'lucide-react';
import { matchApi, WS_URL } from '../services/api';
import Scoreboard from '../components/Scoreboard';
import BallFeed from '../components/BallFeed';
import Scorecard from '../components/Scorecard';
import Predictions from '../components/Predictions';
import Leaderboard from '../components/Leaderboard';
import FanChat from '../components/FanChat';
import AskMatch from '../components/AskMatch';
import LiveTicker from '../components/LiveTicker';

const MOBILE_TABS = [
  { id: 'feed', label: 'Feed', icon: Sparkles },
  { id: 'predict', label: 'Predict', icon: Target },
  { id: 'chat', label: 'Chat', icon: MessageSquare },
  { id: 'ask', label: 'Ask AI', icon: Bot },
];

export default function DemoMatchCentre({ user }) {
  const id = 'demo';
  const [match, setMatch] = useState(null);
  const [balls, setBalls] = useState([]);
  const [predictions, setPredictions] = useState([]);
  const [leaderboard, setLeaderboard] = useState([]);
  const [chatMessages, setChatMessages] = useState([]);
  const [inningsSummary, setInningsSummary] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [wsStatus, setWsStatus] = useState('connecting');
  const [simulating, setSimulating] = useState(false);
  const [isPaused, setIsPaused] = useState(false);
  const [mobileTab, setMobileTab] = useState('feed');

  const lastSeqRef = useRef(0);
  const pausedRef = useRef(false);
  pausedRef.current = isPaused;

  const refreshSideData = useCallback(async () => {
    try {
      const [lbRes, chatRes] = await Promise.all([
        matchApi.leaderboard(id),
        matchApi.getChat(id),
      ]);
      setLeaderboard(lbRes.leaderboard || []);
      setChatMessages(chatRes.messages || []);
      if (user) {
        const predRes = await matchApi.myPredictions(id);
        setPredictions(predRes.predictions || []);
      } else {
        setPredictions([]);
      }
    } catch {
      // Non-fatal side refresh
    }
  }, [user]);

  useEffect(() => {
    let active = true;
    const init = async () => {
      setLoading(true);
      setError('');
      try {
        const [matchRes, ballsRes] = await Promise.all([
          matchApi.get(id),
          matchApi.balls(id, 0),
        ]);
        if (!active) return;
        setMatch(matchRes.match);
        const initialBalls = ballsRes.balls || [];
        setBalls(initialBalls);
        if (initialBalls.length > 0) {
          lastSeqRef.current = initialBalls[initialBalls.length - 1].seq;
        }
        await refreshSideData();
      } catch (err) {
        if (active) setError(err.response?.data?.detail || 'Failed to load live demo match');
      } finally {
        if (active) setLoading(false);
      }
    };
    init();
    return () => {
      active = false;
    };
  }, [refreshSideData]);

  useEffect(() => {
    let ws = null;
    let reconnectTimer = null;
    let closedByUser = false;

    const connect = () => {
      setWsStatus('connecting');
      const since = lastSeqRef.current;
      ws = new WebSocket(`${WS_URL}/ws?matchId=${encodeURIComponent(id)}&since=${since}`);

      ws.onopen = () => setWsStatus('connected');

      ws.onmessage = (event) => {
        try {
          const msg = JSON.parse(event.data);
          if (msg.type === 'innings_summary') {
            setInningsSummary(msg);
            return;
          }
          if (msg.type === 'match_reset') {
            setBalls([]);
            refreshSideData();
            return;
          }
          if (msg.type === 'ball') {
            if (pausedRef.current) return;
            if (msg.seq <= lastSeqRef.current) return;
            lastSeqRef.current = msg.seq;
            setBalls((prev) => (prev.some((b) => b.seq === msg.seq) ? prev : [...prev, msg]));
            if (msg.score) {
              setMatch((prev) =>
                prev
                  ? {
                      ...prev,
                      runs: msg.score.runs,
                      wickets: msg.score.wickets,
                      overs: msg.score.overs,
                      run_rate: msg.score.run_rate,
                      current_innings: msg.score.innings,
                      current_over: msg.over,
                      last_seq: msg.seq,
                    }
                  : prev
              );
            }
          } else if (msg.type === 'commentary') {
            setBalls((prev) => prev.map((b) => (b.seq === msg.seq ? { ...b, commentary: msg.commentary } : b)));
          } else if (msg.type === 'chat') {
            setChatMessages((prev) => (prev.some((c) => c.id === msg.id) ? prev : [...prev.slice(-49), msg]));
          } else if (msg.type === 'over_complete') {
            refreshSideData();
            if (!pausedRef.current) {
              matchApi
                .get(id)
                .then((r) => {
                  const incoming = r.match;
                  if (incoming && incoming.last_seq >= lastSeqRef.current) {
                    lastSeqRef.current = incoming.last_seq;
                    setMatch(incoming);
                  }
                })
                .catch(() => {});
            }
          }
        } catch {
          // Ignore malformed message
        }
      };

      ws.onclose = () => {
        setWsStatus('reconnecting');
        if (!closedByUser) reconnectTimer = setTimeout(connect, 1500);
      };

      ws.onerror = () => ws.close();
    };

    connect();
    return () => {
      closedByUser = true;
      if (reconnectTimer) clearTimeout(reconnectTimer);
      if (ws) ws.close();
    };
  }, [refreshSideData]);

  const handleTogglePause = async () => {
    const nextPaused = !isPaused;
    setIsPaused(nextPaused);
    if (!nextPaused) {
      try {
        const [matchRes, missedRes] = await Promise.all([
          matchApi.get(id),
          matchApi.balls(id, lastSeqRef.current),
        ]);
        setMatch(matchRes.match);
        const missed = missedRes.balls || [];
        if (missed.length > 0) {
          lastSeqRef.current = missed[missed.length - 1].seq;
          setBalls((prev) => {
            const seen = new Set(prev.map((b) => b.seq));
            return [...prev, ...missed.filter((b) => !seen.has(b.seq))];
          });
        }
      } catch {
        // Non-fatal catch-up
      }
    }
  };

  const handleSimulate = async () => {
    setSimulating(true);
    try {
      await matchApi.simulate(id);
    } finally {
      setSimulating(false);
    }
  };

  if (error) {
    return (
      <main className="mx-auto max-w-4xl px-4 py-12">
        <div role="alert" className="glass-panel flex items-center gap-3 rounded-2xl border-rose-500/40 p-6 text-rose-200">
          <AlertCircle className="h-5 w-5 shrink-0 text-rose-400" aria-hidden="true" />
          <span>{error}</span>
        </div>
      </main>
    );
  }

  return (
    <div className="bg-[#050811] overflow-x-hidden">
      <LiveTicker match={match} latestBall={balls[balls.length - 1]} />

      <main className="mx-auto max-w-7xl px-3 py-5 sm:px-6 space-y-5 min-w-0">
        <Scoreboard
          match={match}
          balls={balls}
          wsStatus={wsStatus}
          user={user}
          onSimulate={handleSimulate}
          simulating={simulating}
          isPaused={isPaused}
          onTogglePause={handleTogglePause}
        />

        {/* G2: AI Innings Summary (3 grounded highlights) */}
        {inningsSummary?.highlights?.length > 0 && (
          <section aria-label="Innings Summary" className="glass-panel rounded-2xl border-[#FACC15]/40 p-4">
            <h2 className="font-heading text-sm font-bold text-[#FACC15] flex items-center gap-2 mb-2">
              <Award className="h-4 w-4" aria-hidden="true" />
              Innings {inningsSummary.innings} Summary — 3 Highlights
            </h2>
            <ul className="space-y-1 text-xs text-slate-200 list-disc list-inside">
              {inningsSummary.highlights.map((h, i) => (
                <li key={i}>{h}</li>
              ))}
            </ul>
          </section>
        )}

        {/* Mobile Tab Switcher */}
        <div className="grid grid-cols-4 gap-1.5 rounded-2xl border border-white/10 bg-[#0B1220] p-1.5 lg:hidden" role="tablist">
          {MOBILE_TABS.map(({ id: tabId, label, icon: Icon }) => (
            <button
              key={tabId}
              type="button"
              role="tab"
              aria-selected={mobileTab === tabId}
              onClick={() => setMobileTab(tabId)}
              className={`flex min-h-[44px] flex-col items-center justify-center gap-1 rounded-xl text-[11px] font-semibold transition-colors cursor-pointer ${
                mobileTab === tabId
                  ? 'bg-[#19D879]/20 text-[#19D879] border border-[#19D879]/40'
                  : 'text-[#94A3B8] hover:text-white'
              }`}
            >
              <Icon className="h-4 w-4" aria-hidden="true" />
              {label}
            </button>
          ))}
        </div>

        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          <div className="lg:col-span-7 space-y-6">
            <div className={mobileTab === 'feed' ? 'block space-y-6' : 'hidden lg:block lg:space-y-6'}>
              <BallFeed balls={balls} loading={loading} />
              <Scorecard
                balls={balls}
                currentInnings={match?.current_innings || 1}
                battingTeam={match?.batting_team}
                bowlingTeam={match?.bowling_team}
              />
            </div>
            <div className={mobileTab === 'ask' ? 'block' : 'hidden lg:block'}>
              <AskMatch matchId={id} match={match} balls={balls} />
            </div>
          </div>

          <div className="lg:col-span-5 space-y-6">
            <div className={mobileTab === 'predict' ? 'block space-y-6' : 'hidden lg:block lg:space-y-6'}>
              <Predictions
                matchId={id}
                match={match}
                user={user}
                predictions={predictions}
                onPredicted={refreshSideData}
              />
              <Leaderboard entries={leaderboard} loading={loading} />
            </div>
            <div className={mobileTab === 'chat' ? 'block' : 'hidden lg:block'}>
              <FanChat matchId={id} messages={chatMessages} user={user} wsStatus={wsStatus} />
            </div>
          </div>
        </div>
      </main>
    </div>
  );
}
