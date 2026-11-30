// Shared presentation maps so every view colours things the same way.
import type { IssueStatus, IssueType, Priority } from "@/lib/types";

export const STATUS_COLOR: Record<IssueStatus, string> = {
  backlog: "bg-stone-100 text-stone-700",
  todo: "bg-sky-100 text-sky-700",
  in_progress: "bg-amber-100 text-amber-800",
  done: "bg-emerald-100 text-emerald-700",
  wont_do: "bg-stone-200 text-stone-500 line-through",
};

/** Tinted control surfaces for status pickers (no strike-through, ring for definition). */
export const STATUS_SOFT: Record<IssueStatus, string> = {
  backlog: "bg-stone-100 text-stone-700 ring-stone-200",
  todo: "bg-sky-50 text-sky-800 ring-sky-200",
  in_progress: "bg-amber-50 text-amber-900 ring-amber-200",
  done: "bg-emerald-50 text-emerald-800 ring-emerald-200",
  wont_do: "bg-stone-100 text-stone-500 ring-stone-200",
};

/** Solid fills for the prominent status button at the top of an issue. */
export const STATUS_SOLID: Record<IssueStatus, string> = {
  backlog: "bg-stone-500 text-white ring-stone-600",
  todo: "bg-sky-600 text-white ring-sky-700",
  in_progress: "bg-amber-500 text-white ring-amber-600",
  done: "bg-emerald-600 text-white ring-emerald-700",
  wont_do: "bg-stone-400 text-white ring-stone-500",
};

export const PRIORITY_COLOR: Record<Priority, string> = {
  urgent: "text-red-700",
  high: "text-orange-600",
  medium: "text-[var(--muted)]",
  low: "text-stone-400",
};

export const PRIORITY_GLYPH: Record<Priority, string> = {
  urgent: "▲▲",
  high: "▲",
  medium: "▬",
  low: "▼",
};

export const TYPE_GLYPH: Record<IssueType, string> = { epic: "◆", task: "■", subtask: "▪" };

/** Blocked / on-hold badges. */
export const BLOCKED_BADGE = "bg-red-100 text-red-700";
export const ON_HOLD_BADGE = "bg-[var(--warn-soft)] text-[var(--warn)]";

/** Section colours (from news-briefing) — used for rooms without a colour, epics in the graph. */
export const SECTION_COLORS = ["#e11d48", "#059669", "#ea580c", "#2563eb", "#7c3aed", "#db2777"];

export function formatCents(cents: number | null | undefined): string {
  if (cents == null) return "—";
  return (cents / 100).toLocaleString("en-US", {
    style: "currency",
    currency: "USD",
    maximumFractionDigits: cents % 100 === 0 ? 0 : 2,
  });
}
