// Small display/parse helpers for dates and money in issue views.
import { CLOSED_STATUSES, type Issue } from "@/lib/types";

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

/** Local calendar date as YYYY-MM-DD. */
export function todayISO(now: Date = new Date()): string {
  const m = String(now.getMonth() + 1).padStart(2, "0");
  const d = String(now.getDate()).padStart(2, "0");
  return `${now.getFullYear()}-${m}-${d}`;
}

/**
 * "2026-12-01" -> "Dec 1" (same year as `today`) or "Dec 1, 2027".
 * Parsed by hand: `new Date("2026-12-01")` is UTC midnight, which shows as the previous day
 * west of Greenwich.
 */
export function formatDate(date: string | null | undefined, today?: string): string {
  if (!date) return "—";
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(date);
  if (!m) return date;
  const [, y, mo, d] = m;
  const base = `${MONTHS[Number(mo) - 1]} ${Number(d)}`;
  return today && today.slice(0, 4) === y ? base : `${base}, ${y}`;
}

/**
 * Full timestamp for activity rows: "Nov 30, 2026 · 3:42 PM" in local time, or with
 * `utc` the same in UTC plus a " UTC" suffix (a timezone-independent server render).
 */
export function formatTimestamp(iso: string, opts: { utc?: boolean } = {}): string {
  const dt = new Date(iso);
  if (Number.isNaN(dt.getTime())) return iso;
  const u = opts.utc;
  const [y, mo, d, h, mi] = u
    ? [dt.getUTCFullYear(), dt.getUTCMonth(), dt.getUTCDate(), dt.getUTCHours(), dt.getUTCMinutes()]
    : [dt.getFullYear(), dt.getMonth(), dt.getDate(), dt.getHours(), dt.getMinutes()];
  const hh = h % 12 === 0 ? 12 : h % 12;
  const mm = String(mi).padStart(2, "0");
  return `${MONTHS[mo]} ${d}, ${y} · ${hh}:${mm} ${h < 12 ? "AM" : "PM"}${u ? " UTC" : ""}`;
}

export function isOverdue(issue: Pick<Issue, "dueDate" | "status">, today: string): boolean {
  return !!issue.dueDate && issue.dueDate < today && !CLOSED_STATUSES.includes(issue.status);
}

/** Dollar text from a form ("1,250.5", "$80") -> cents. Empty -> null. */
export function parseDollars(
  text: string,
): { ok: true; cents: number | null } | { ok: false; error: string } {
  const cleaned = text.replace(/[$,\s]/g, "");
  if (cleaned === "") return { ok: true, cents: null };
  if (!/^\d+(\.\d{0,2})?$|^\.\d{1,2}$/.test(cleaned)) {
    return { ok: false, error: `"${text}" isn't a dollar amount` };
  }
  return { ok: true, cents: Math.round(Number(cleaned) * 100) };
}

/** Cents -> text for a dollar input: 125000 -> "1250", 12550 -> "125.50". */
export function centsToInput(cents: number | null | undefined): string {
  if (cents == null) return "";
  return cents % 100 === 0 ? String(cents / 100) : (cents / 100).toFixed(2);
}

export type VarianceTone = "over" | "under" | "even";

export function varianceTone(cents: number): VarianceTone {
  return cents > 0 ? "over" : cents < 0 ? "under" : "even";
}

export const VARIANCE_CLASS: Record<VarianceTone, string> = {
  over: "text-[var(--danger)]",
  under: "text-[var(--accent)]",
  even: "text-[var(--muted)]",
};

/** actual - est, only when both are known. */
export function ownVariance(est: number | null, actual: number | null): number | null {
  return est != null && actual != null ? actual - est : null;
}
