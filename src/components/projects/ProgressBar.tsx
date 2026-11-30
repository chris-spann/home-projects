export default function ProgressBar({
  done,
  total,
  pct,
  color = "var(--accent)",
}: {
  done: number;
  total: number;
  pct: number;
  color?: string;
}) {
  return (
    <div className="flex items-center gap-2">
      <div
        role="progressbar"
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={pct}
        aria-label={`${done} of ${total} done`}
        className="h-1.5 w-full min-w-16 overflow-hidden rounded-full bg-stone-200"
      >
        <div className="h-full rounded-full" style={{ width: `${pct}%`, background: color }} />
      </div>
      <span
        className="shrink-0 text-xs text-[var(--muted)] tabular-nums"
        title={total === 0 ? undefined : `${done} of ${total} done`}
      >
        {total === 0 ? "—" : `${pct}%`}
      </span>
    </div>
  );
}
