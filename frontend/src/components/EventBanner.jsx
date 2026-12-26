export default function EventBanner({ event }) {
  if (!event) return null;

  const isWicket = event.kind === 'wicket';
  const isSix = event.kind === 'six';

  const style = isWicket
    ? 'from-[#dc2626] via-[#b91c1c] to-[#7f1d1d] border-[#fca5a5]/50 shadow-red-600/40'
    : isSix
    ? 'from-[#16a34a] via-[#15803d] to-[#14532d] border-[#86efac]/60 shadow-emerald-500/40'
    : 'from-[#0284c7] via-[#0369a1] to-[#0c4a6e] border-[#7dd3fc]/60 shadow-sky-500/40';

  const title = isWicket ? 'WICKET!' : isSix ? 'MASSIVE SIX!' : 'CRACKING FOUR!';
  const badge = isWicket ? 'OUT' : isSix ? '6' : '4';

  return (
    <div
      key={event.seq}
      role="status"
      aria-live="assertive"
      className={`animate-event-flash relative overflow-hidden rounded-2xl border bg-gradient-to-r ${style} px-4 py-3 shadow-2xl`}
    >
      <div className="flex items-center justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0">
          <span className="font-heading inline-flex h-10 min-w-[44px] items-center justify-center rounded-xl bg-black/30 px-2.5 text-lg font-black tracking-tight text-white border border-white/25">
            {badge}
          </span>
          <div className="min-w-0">
            <p className="font-heading text-lg sm:text-xl font-black italic tracking-wider text-white leading-none">
              {title}
            </p>
            <p className="mt-0.5 text-xs font-medium text-white/90 truncate">
              {event.subtitle}
            </p>
          </div>
        </div>
        <span className="font-mono-num hidden sm:inline-flex rounded-lg bg-black/25 px-2.5 py-1 text-xs font-bold text-white/90 border border-white/15">
          {event.overLabel}
        </span>
      </div>
    </div>
  );
}
