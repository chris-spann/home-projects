import Link from "next/link";

/** The top of a list page: title with a small count, one line of context, and the main action.
 *  Projects and Tasks both use it so they read as one app. */
export default function PageHeader({
  title,
  meta,
  description,
  action,
}: {
  title: string;
  /** Small caps note beside the title, e.g. "3 projects". */
  meta?: string;
  description: string;
  action?: { href: string; label: string };
}) {
  return (
    <div className="mb-6 flex flex-wrap items-start justify-between gap-4">
      <div className="min-w-0">
        <div className="flex items-baseline gap-3">
          <h1 className="text-xl font-semibold">{title}</h1>
          {meta && <span className="eyebrow">{meta}</span>}
        </div>
        <p className="mt-1 text-sm text-[var(--muted)]">{description}</p>
      </div>
      {action && (
        <Link
          href={action.href}
          className="rounded-lg bg-[var(--accent)] px-4 py-2 text-sm font-medium text-white hover:opacity-90"
        >
          {action.label}
        </Link>
      )}
    </div>
  );
}
