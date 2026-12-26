import { useEffect, useState } from 'react';
import { BrowserRouter, Navigate, Route, Routes, useLocation } from 'react-router-dom';
import { AnimatePresence, motion, MotionConfig } from 'framer-motion';
import Navbar from './components/Navbar';
import Home from './pages/Home';
import Match from './pages/Match';
import DemoMatchCentre from './pages/DemoMatchCentre';
import SeriesPage from './pages/SeriesPage';
import TeamsPage from './pages/TeamsPage';
import PredictionsPage from './pages/PredictionsPage';
import LeaderboardPage from './pages/LeaderboardPage';
import Login from './pages/Login';
import Signup from './pages/Signup';
import { authApi } from './services/api';

function AnimatedRoutes({ user, setUser }) {
  const location = useLocation();
  return (
    <AnimatePresence mode="wait">
      <motion.div
        key={location.pathname}
        initial={{ opacity: 0, y: 6 }}
        animate={{ opacity: 1, y: 0 }}
        exit={{ opacity: 0, y: -4 }}
        transition={{ duration: 0.2 }}
      >
        <Routes location={location}>
          <Route path="/" element={<Home />} />
          <Route path="/match/demo" element={<DemoMatchCentre user={user} />} />
          <Route path="/match/:id" element={<Match user={user} />} />
          <Route path="/series" element={<SeriesPage />} />
          <Route path="/teams" element={<TeamsPage />} />
          <Route path="/predictions" element={<PredictionsPage user={user} />} />
          <Route path="/leaderboard" element={<LeaderboardPage />} />
          <Route path="/login" element={<Login onAuth={setUser} />} />
          <Route path="/signup" element={<Signup onAuth={setUser} />} />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </motion.div>
    </AnimatePresence>
  );
}

export default function App() {
  const [user, setUser] = useState(null);

  useEffect(() => {
    const token = localStorage.getItem('krikbuzz_token');
    if (!token) return;
    authApi
      .me()
      .then((res) => setUser(res.user))
      .catch(() => {
        localStorage.removeItem('krikbuzz_token');
        setUser(null);
      });
  }, []);

  const handleLogout = () => {
    localStorage.removeItem('krikbuzz_token');
    setUser(null);
  };

  return (
    <MotionConfig reducedMotion="user">
      <BrowserRouter basename={import.meta.env.BASE_URL}>
        <div className="min-h-screen overflow-x-hidden bg-[#050811] text-[#F8FAFC]">
          <Navbar user={user} onLogout={handleLogout} />
          <AnimatedRoutes user={user} setUser={setUser} />
        </div>
      </BrowserRouter>
    </MotionConfig>
  );
}
