// News-briefing style section bar: coloured square, uppercase tracked title, count badge.
export default function SectionHeader({
  color,
  title,
  count,
  countLabel,
  before,
  after,
}: {
  color: string;
  title: React.ReactNode;
  count?: number;
  /** Tooltip / screen-reader text for the badge, e.g. "3 open tasks". */
  countLabel?: string;
  /** Rendered left of the square (e.g. a collapse toggle). */
  before?: React.ReactNode;
  /** Rendered between the title and the badge. */
  after?: React.ReactNode;
}) {
  return (
    <div className="flex items-center gap-3 border-b border-[var(--border)] bg-[var(--bg)] px-4 py-3">
      {before}
      <span
        aria-hidden="true"
        className="block h-2.5 w-2.5 shrink-0 rounded-[2px]"
        style={{ background: color }}
      />
      <h2 className="min-w-0 truncate text-[13px] font-extrabold tracking-[0.18em] uppercase">
        {title}
      </h2>
      {after}
      {count !== undefined && (
        <span
          title={countLabel}
          aria-label={countLabel}
          className="ml-auto inline-block shrink-0 rounded px-2 py-0.5 font-mono text-[11px] font-bold text-white"
          style={{ background: color }}
        >
          {count}
        </span>
      )}
    </div>
  );
}
