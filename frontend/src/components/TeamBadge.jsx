const TEAM_META = {
  IND: {
    name: 'India',
    bg: 'from-[#0057B8] to-[#003380]',
    ring: 'ring-[#38bdf8]/50',
    accent: '#0070f3',
    text: 'text-white',
  },
  AUS: {
    name: 'Australia',
    bg: 'from-[#FACC15] to-[#CA8A04]',
    ring: 'ring-[#fde047]/60',
    accent: '#facc15',
    text: 'text-[#0f172a]',
  },
};

function FlagSvg({ code, className = 'h-6 w-8' }) {
  if (code === 'IND') {
    return (
      <svg viewBox="0 0 36 24" className={`${className} rounded-sm shadow-sm shrink-0`} aria-hidden="true">
        <rect width="36" height="8" fill="#FF9933" />
        <rect y="8" width="36" height="8" fill="#FFFFFF" />
        <rect y="16" width="36" height="8" fill="#138808" />
        <circle cx="18" cy="12" r="2.8" fill="none" stroke="#000080" strokeWidth="0.9" />
        <circle cx="18" cy="12" r="0.6" fill="#000080" />
      </svg>
    );
  }
  if (code === 'AUS') {
    return (
      <svg viewBox="0 0 36 24" className={`${className} rounded-sm shadow-sm shrink-0`} aria-hidden="true">
        <rect width="36" height="24" fill="#012169" />
        {/* Simplified Union Jack canton */}
        <rect x="0" y="0" width="16" height="12" fill="#012169" />
        <path d="M0 0L16 12M16 0L0 12" stroke="#FFFFFF" strokeWidth="2.4" />
        <path d="M0 0L16 12M16 0L0 12" stroke="#C8102E" strokeWidth="1.2" />
        <path d="M8 0V12M0 6H16" stroke="#FFFFFF" strokeWidth="3.6" />
        <path d="M8 0V12M0 6H16" stroke="#C8102E" strokeWidth="2" />
        {/* Southern Cross stars */}
        <circle cx="27" cy="6" r="1.2" fill="#FFFFFF" />
        <circle cx="31" cy="10" r="1.1" fill="#FFFFFF" />
        <circle cx="27" cy="17" r="1.3" fill="#FFFFFF" />
        <circle cx="23" cy="11" r="1" fill="#FFFFFF" />
        <circle cx="8" cy="18" r="1.9" fill="#FFFFFF" />
      </svg>
    );
  }
  return (
    <div
      className={`${className} flex items-center justify-center rounded-sm bg-slate-700 text-[10px] font-bold text-white shrink-0`}
      aria-hidden="true"
    >
      {code?.slice(0, 3) || 'T'}
    </div>
  );
}

export default function TeamBadge({ code = 'IND', size = 'md', showFlag = true }) {
  const meta = TEAM_META[code] || {
    name: code,
    bg: 'from-slate-600 to-slate-800',
    ring: 'ring-slate-500/40',
    text: 'text-white',
  };

  if (size === 'sm') {
    return (
      <span className="inline-flex items-center gap-1.5">
        {showFlag && <FlagSvg code={code} className="h-3.5 w-5" />}
        <span className="font-heading text-xs font-bold tracking-wide">{code}</span>
      </span>
    );
  }

  return (
    <div
      className={`inline-flex items-center gap-2.5 rounded-xl bg-gradient-to-br ${meta.bg} px-3 py-1.5 ring-1 ${meta.ring} shadow-lg ${meta.text}`}
    >
      {showFlag && <FlagSvg code={code} className="h-5 w-7" />}
      <span className="font-heading text-sm font-black tracking-wider">{code}</span>
    </div>
  );
}

export { FlagSvg, TEAM_META };
