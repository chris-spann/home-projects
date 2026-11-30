// Shared presentation maps so every view colours things the same way.
import type { IssueStatus, IssueType, Priority } from "@/lib/types";

export const STATUS_COLOR: Record<IssueStatus, string> = {
  backlog: "bg-stone-100 text-stone-700",
  todo: "bg-sky-100 text-sky-700",
  in_progress: "bg-amber-100 text-amber-800",
  done: "bg-emerald-100 text-emerald-700",
  wont_do: "bg-stone-200 text-stone-500 line-through",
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
