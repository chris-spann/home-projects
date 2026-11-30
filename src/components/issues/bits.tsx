// Small presentational pieces shared by the list and detail views. No hooks, so they render
// in both server and client components.
import Link from "next/link";
import {
  ISSUE_STATUSES,
  ISSUE_TYPES,
  PRIORITIES,
  issueKey,
  type IssueStatus,
  type IssueType,
  type Priority,
} from "@/lib/types";
import {
  BLOCKED_BADGE,
  ON_HOLD_BADGE,
  PRIORITY_COLOR,
  PRIORITY_GLYPH,
  STATUS_COLOR,
  TYPE_GLYPH,
} from "@/lib/ui";

const label = (list: { value: string; label: string }[], v: string) =>
  list.find((x) => x.value === v)?.label ?? v;

export const typeLabel = (t: IssueType) => label(ISSUE_TYPES, t);
export const statusLabel = (s: IssueStatus) => label(ISSUE_STATUSES, s);
export const priorityLabel = (p: Priority) => label(PRIORITIES, p);

export function TypeGlyph({ type }: { type: IssueType }) {
  return (
    <span
      className={`select-none ${type === "epic" ? "text-[var(--accent)]" : "text-[var(--muted)]"}`}
      title={typeLabel(type)}
      aria-label={typeLabel(type)}
    >
      {TYPE_GLYPH[type]}
    </span>
  );
}

export function PriorityGlyph({ priority }: { priority: Priority }) {
  return (
    <span
      className={`text-xs select-none ${PRIORITY_COLOR[priority]}`}
      title={`${priorityLabel(priority)} priority`}
      aria-label={`${priorityLabel(priority)} priority`}
    >
      {PRIORITY_GLYPH[priority]}
    </span>
  );
}

/** "◆ HP-3" — glyph + key, monospace like the eyebrow labels. */
export function IssueKey({ type, issueKeyNum }: { type: IssueType; issueKeyNum: number }) {
  return (
    <span className="inline-flex items-center gap-1.5 whitespace-nowrap">
      <TypeGlyph type={type} />
      <span className="font-mono text-xs text-[var(--muted)]">{issueKey(issueKeyNum)}</span>
    </span>
  );
}

/** Read-only status pill (the editable one is IssueStatusSelect). */
export function StatusBadge({ status }: { status: IssueStatus }) {
  return (
    <span
      className={`inline-block rounded-full px-2 py-0.5 text-xs font-medium whitespace-nowrap ${STATUS_COLOR[status]}`}
    >
      {statusLabel(status)}
    </span>
  );
}

export function BlockedBadge({ blockerKeys }: { blockerKeys: string[] }) {
  if (blockerKeys.length === 0) return null;
  return (
    <span
      className={`inline-block rounded-full px-2 py-0.5 text-[11px] font-medium whitespace-nowrap ${BLOCKED_BADGE}`}
      title={`Blocked by ${blockerKeys.join(", ")}`}
    >
      Blocked by {blockerKeys.length}
    </span>
  );
}

export function OnHoldBadge({ reason }: { reason: string | null }) {
  return (
    <span
      className={`inline-block rounded-full px-2 py-0.5 text-[11px] font-medium whitespace-nowrap ${ON_HOLD_BADGE}`}
      title={reason ? `On hold: ${reason}` : "On hold"}
    >
      On hold
    </span>
  );
}

/** News-briefing style section header: colour square, title, count badge, optional action. */
export function SectionHeader({
  title,
  color,
  count,
  action,
}: {
  title: string;
  color: string;
  count?: number | string;
  action?: React.ReactNode;
}) {
  return (
    <div className="mb-3 flex items-center gap-3">
      <span className="block h-2.5 w-2.5 rounded-[2px]" style={{ background: color }} />
      <h2 className="text-sm font-semibold tracking-tight">{title}</h2>
      {count != null && (
        <span
          className="rounded px-2 py-0.5 font-mono text-[11px] font-bold text-white"
          style={{ background: color }}
        >
          {count}
        </span>
      )}
      {action && <div className="ml-auto">{action}</div>}
    </div>
  );
}

export function Card({
  children,
  className = "",
}: {
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <section
      className={`rounded-xl border border-[var(--border)] bg-[var(--surface)] p-5 ${className}`}
    >
      {children}
    </section>
  );
}

export const primaryButton =
  "rounded-lg bg-[var(--accent)] px-4 py-2 text-sm text-white hover:opacity-90 disabled:opacity-50";
export const secondaryButton =
  "rounded-lg border border-[var(--border)] bg-[var(--surface)] px-4 py-2 text-sm hover:bg-[var(--bg)] disabled:opacity-50";
export const smallPrimaryButton =
  "rounded-lg bg-[var(--accent)] px-3 py-1.5 text-sm text-white hover:opacity-90 disabled:opacity-50";
export const iconButton =
  "inline-flex h-7 w-7 items-center justify-center rounded-md text-base leading-none text-[var(--muted)] hover:bg-[var(--danger)]/10 hover:text-[var(--danger)] disabled:opacity-40";

export function AddLink({ href, children }: { href: string; children: React.ReactNode }) {
  return (
    <Link
      href={href}
      className="rounded-lg bg-[var(--accent-soft)] px-2.5 py-1 text-xs font-medium text-[var(--accent)] hover:opacity-80"
    >
      {children}
    </Link>
  );
}
