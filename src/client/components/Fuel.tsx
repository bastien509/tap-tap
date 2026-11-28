/** The fuel gauge: one painted cell per unit of fuel. */
export function Fuel({ left, tank, tries }: { left: number; tank: number; tries: number }) {
  const low = left <= 3;
  return (
    <div className="flex items-center gap-2" aria-label={`Fuel ${left} of ${tank}`} role="meter" aria-valuemin={0} aria-valuemax={tank} aria-valuenow={left}>
      <span className="text-sm" aria-hidden>
        ⛽
      </span>
      <div className="flex-1 flex gap-[2px] h-3">
        {Array.from({ length: tank }, (_, i) => (
          <span
            key={i}
            className="flex-1 rounded-sm transition-colors"
            style={{ background: i < left ? (low ? 'var(--red)' : left <= tank / 3 ? 'var(--yellow)' : 'var(--green)') : 'var(--line)' }}
          />
        ))}
      </div>
      <span className={`text-xs font-black w-6 text-right ${low ? 'animate-pulse' : ''}`} style={{ color: low ? 'var(--red)' : 'var(--ink)' }}>
        {left}
      </span>
      {tries > 1 && <span className="chip">try {tries}</span>}
    </div>
  );
}
