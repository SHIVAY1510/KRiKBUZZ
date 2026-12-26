import { Link, useLocation } from 'react-router-dom';
import { LogOut, User, Shield, Radio } from 'lucide-react';

export default function Navbar({ user, onLogout }) {
  const location = useLocation();
  const isHome = location.pathname === '/';
  const hash = location.hash;

  const navItems = [
    { label: 'Home', to: '/', active: isHome && !hash },
    { label: 'Live Scores', to: '/#live', active: isHome && hash === '#live' },
    { label: 'Upcoming', to: '/#upcoming', active: isHome && hash === '#upcoming' },
    { label: 'Results', to: '/#recent', active: isHome && hash === '#recent' },
    { label: 'Series', to: '/series', active: location.pathname === '/series' },
    { label: 'Teams', to: '/teams', active: location.pathname === '/teams' },
    { label: 'Predictions', to: '/predictions', active: location.pathname === '/predictions' },
    { label: 'Leaderboard', to: '/leaderboard', active: location.pathname === '/leaderboard' },
  ];

  return (
    <header className="sticky top-0 z-50 border-b border-white/10 bg-[#050811]/85 backdrop-blur-xl">
      <div className="mx-auto flex h-14 max-w-7xl items-center justify-between gap-3 px-3 sm:px-6">
        <div className="flex items-center gap-4 lg:gap-7 min-w-0">
          <Link to="/" className="flex items-center gap-2 shrink-0 rounded-lg py-1 group">
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-gradient-to-br from-[#19D879] to-[#0ea5e9] text-[#050811] font-heading font-black text-base shadow-lg shadow-[#19D879]/30 transition-transform group-hover:scale-105">
              K
            </div>
            <span className="font-heading text-base sm:text-lg font-black tracking-tight text-[#F8FAFC]">
              KRiK<span className="text-[#19D879]">BUZZ</span>
            </span>
            <span className="hidden sm:inline-flex items-center gap-1 rounded bg-[#19D879]/15 border border-[#19D879]/30 px-1.5 py-0.5 text-[9px] font-black uppercase tracking-widest text-[#19D879]">
              <Radio className="h-2.5 w-2.5" aria-hidden="true" /> Real Data
            </span>
          </Link>

          <nav className="hidden lg:flex items-center gap-1" aria-label="Main navigation">
            {navItems.map((item) => (
              <Link
                key={item.label}
                to={item.to}
                aria-current={item.active ? 'page' : undefined}
                className={`inline-flex h-9 items-center rounded-lg px-3 text-xs lg:text-sm font-medium transition-all ${
                  item.active
                    ? 'bg-white/10 text-[#19D879] border border-[#19D879]/30'
                    : 'text-[#94A3B8] hover:text-[#F8FAFC] hover:bg-white/5'
                }`}
              >
                {item.label}
              </Link>
            ))}
          </nav>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          {user ? (
            <>
              <div className="flex h-9 items-center gap-1.5 rounded-lg bg-[#0B1220] border border-white/10 px-2.5 text-xs">
                {user.role === 'admin' ? (
                  <Shield className="h-3.5 w-3.5 text-[#FACC15] shrink-0" aria-hidden="true" />
                ) : (
                  <User className="h-3.5 w-3.5 text-[#19D879] shrink-0" aria-hidden="true" />
                )}
                <span className="font-semibold text-[#F8FAFC] max-w-[85px] sm:max-w-[130px] truncate">
                  {user.name}
                </span>
              </div>
              <button
                type="button"
                onClick={onLogout}
                aria-label="Log out"
                className="inline-flex h-9 items-center justify-center gap-1.5 rounded-lg border border-white/15 bg-[#0B1220] px-2.5 sm:px-3 text-xs font-medium text-[#94A3B8] hover:text-rose-300 hover:border-rose-500/50 transition-colors cursor-pointer"
              >
                <LogOut className="h-3.5 w-3.5" aria-hidden="true" />
                <span className="hidden sm:inline">Logout</span>
              </button>
            </>
          ) : (
            <>
              <Link
                to="/login"
                className="inline-flex h-9 items-center rounded-lg border border-white/15 bg-[#0B1220] px-3 text-xs font-semibold text-[#F8FAFC] hover:border-white/35 transition-colors"
              >
                Login
              </Link>
              <Link
                to="/signup"
                className="inline-flex h-9 items-center rounded-lg bg-[#19D879] px-3 text-xs font-black text-[#050811] hover:bg-[#3ee893] transition-colors shadow-lg shadow-[#19D879]/25"
              >
                Sign Up
              </Link>
            </>
          )}
        </div>
      </div>

      {/* Compact mobile nav bar */}
      <nav
        className="flex lg:hidden items-center gap-1 overflow-x-auto border-t border-white/10 bg-[#050811]/95 px-3 py-1.5 pro-scroll"
        aria-label="Mobile navigation"
      >
        {navItems.map((item) => (
          <Link
            key={item.label}
            to={item.to}
            className={`shrink-0 rounded-lg px-2.5 py-1.5 text-xs font-medium transition-colors ${
              item.active ? 'bg-white/10 text-[#19D879]' : 'text-[#94A3B8]'
            }`}
          >
            {item.label}
          </Link>
        ))}
      </nav>
    </header>
  );
}
