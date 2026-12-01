import PriorityIcon from "@/components/PriorityIcon";
// Small presentational pieces shared by the list and detail views. No hooks, so they render
// in both server and client components.
import Link from "next/link";
import {
  ISSUE_STATUSES,
  ISSUE_TYPES,
  PRIORITIES,
  type IssueStatus,
  type IssueType,
  type Priority,
} from "@/lib/types";
import { BLOCKED_BADGE, ON_HOLD_BADGE, PRIORITY_COLOR, STATUS_COLOR, TYPE_GLYPH } from "@/lib/ui";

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
    <span className="inline-flex align-middle select-none">
      <PriorityIcon priority={priority} />
    </span>
  );
}

/** Signal-bar icon plus the word, tinted by urgency — the one priority look for every table. */
export function PriorityLabel({ priority }: { priority: Priority }) {
  return (
    <span
      className={`inline-flex items-center gap-1.5 whitespace-nowrap ${PRIORITY_COLOR[priority]}`}
    >
      <PriorityIcon priority={priority} />
      {priorityLabel(priority)}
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

/** "Waiting on 2" — names the blockers on hover. */
export function BlockedBadge({ blockers }: { blockers: string[] }) {
  if (blockers.length === 0) return null;
  return (
    <span
      className={`inline-block rounded-full px-2 py-0.5 text-[11px] font-medium whitespace-nowrap ${BLOCKED_BADGE}`}
      title={`Waiting on: ${blockers.join(", ")}`}
    >
      {blockers.length === 1 ? "Blocked" : `Blocked by ${blockers.length}`}
    </span>
  );
}

/** Thin read-only progress bar with an optional percentage. */
export function ProgressBar({
  pct,
  label = true,
  className = "",
}: {
  pct: number;
  label?: boolean;
  className?: string;
}) {
  const full = pct >= 100;
  return (
    <span
      className={`inline-flex items-center gap-2 ${className}`}
      role="progressbar"
      aria-valuenow={pct}
      aria-valuemin={0}
      aria-valuemax={100}
      aria-label={`${pct}% done`}
    >
      <span className="h-1.5 min-w-10 flex-1 overflow-hidden rounded-full bg-[#ebe8e2]">
        <span
          className={`block h-full rounded-full ${full ? "bg-emerald-600" : "bg-[var(--accent)]"}`}
          style={{ width: `${pct}%` }}
        />
      </span>
      {label && (
        <span className="w-8 text-right text-[11px] text-[var(--muted)] tabular-nums">{pct}%</span>
      )}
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
  id,
}: {
  children: React.ReactNode;
  className?: string;
  id?: string;
}) {
  return (
    <section
      id={id}
      className={`rounded-xl border border-[var(--border)] bg-[var(--surface)] p-5 ${className}`}
    >
      {children}
    </section>
  );
}

/** Secondary toolbar control: matches the filter chips on Tasks. */
export const toolbarButton =
  "inline-flex h-9 shrink-0 items-center gap-1.5 rounded-lg bg-[var(--surface)] px-3 text-sm whitespace-nowrap text-[var(--ink)] ring-1 ring-[var(--border)] transition-colors ring-inset hover:bg-[var(--bg)]";

/** Table cells on both list pages: same rhythm, with a little more room at the edges. */
export const TH = "px-2 py-2.5 first:pl-4 last:pr-4";
export const TD = "px-2 py-2 align-middle first:pl-4 last:pr-4";
export const TABLE_HEAD_ROW =
  "border-b border-[var(--border)] text-left text-[11px] font-medium tracking-wide text-[var(--muted)] uppercase";
/** Finished rows read as finished without fading their controls. */
export const closedRow = (status: string) =>
  status === "done" || status === "wont_do" ? "text-[var(--muted)]" : "";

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
