// Display helpers shared by the projects / vendors / rooms views. Pure, client-safe.
import type { CostRollup } from "@/lib/types";
import { formatCents } from "@/lib/ui";

export type VarianceTone = "under" | "over" | "even" | "none";

export interface BudgetDisplay {
  est: string;
  actual: string;
  /** e.g. "$120 over", "$40 under", "On budget", or "—" when nothing is comparable. */
  variance: string;
  tone: VarianceTone;
}

/** Rollup -> strings for the budget column. Zero totals read as "—" (nothing entered). */
export function budgetDisplay(rollup: CostRollup): BudgetDisplay {
  const est = rollup.estCents === 0 ? "—" : formatCents(rollup.estCents);
  const actual = rollup.actualCents === 0 ? "—" : formatCents(rollup.actualCents);
  const v = rollup.varianceCents;
  // Variance is only over items with both an estimate and an actual, so with no
  // actuals logged there is nothing to compare yet.
  if (rollup.actualCents === 0 && v === 0) return { est, actual, variance: "—", tone: "none" };
  if (v === 0) return { est, actual, variance: "On budget", tone: "even" };
  const amount = formatCents(Math.abs(v));
  return v > 0
    ? { est, actual, variance: `${amount} over`, tone: "over" }
    : { est, actual, variance: `${amount} under`, tone: "under" };
}

export const VARIANCE_CLASS: Record<VarianceTone, string> = {
  under: "text-emerald-700",
  over: "text-[var(--danger)]",
  even: "text-[var(--muted)]",
  none: "text-[var(--muted)]",
};

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

/**
 * "2026-12-01" -> "Dec 1" (same year as `today`) or "Dec 1, 2027". Parsed by hand so
 * a date-only value never shifts a day in a timezone west of UTC.
 */
export function formatDate(iso: string | null | undefined, today?: string): string {
  if (!iso) return "—";
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(iso);
  if (!m) return "—";
  const [, y, mo, d] = m;
  const base = `${MONTHS[Number(mo) - 1]} ${Number(d)}`;
  return today && today.startsWith(y) ? base : `${base}, ${y}`;
}

export type DueState = "overdue" | "soon" | "ok" | "none";

/** Overdue / due within 7 days, comparing date-only ISO strings. Closed work is never late. */
export function dueState(iso: string | null, today: string, closed: boolean): DueState {
  if (!iso || closed) return "none";
  const due = iso.slice(0, 10);
  if (due < today) return "overdue";
  const soon = new Date(`${today}T00:00:00Z`);
  soon.setUTCDate(soon.getUTCDate() + 7);
  return due <= soon.toISOString().slice(0, 10) ? "soon" : "ok";
}

export const DUE_CLASS: Record<DueState, string> = {
  overdue: "font-medium text-[var(--danger)]",
  soon: "font-medium text-[var(--warn)]",
  ok: "",
  none: "text-[var(--muted)]",
};

/** Local calendar date as "YYYY-MM-DD". */
export function todayIso(now: Date = new Date()): string {
  const p = (n: number) => String(n).padStart(2, "0");
  return `${now.getFullYear()}-${p(now.getMonth() + 1)}-${p(now.getDate())}`;
}

/** "#abc" / "#aabbcc" (case-insensitive). */
export function isHexColor(value: string): boolean {
  return /^#(?:[0-9a-f]{3}|[0-9a-f]{6})$/i.test(value.trim());
}

/** Normalises "#ABC" -> "#aabbcc"; returns null for anything that isn't a hex colour. */
export function normalizeHex(value: string): string | null {
  const v = value.trim().toLowerCase();
  if (!isHexColor(v)) return null;
  if (v.length === 4) return `#${v[1]}${v[1]}${v[2]}${v[2]}${v[3]}${v[3]}`;
  return v;
}

/** Turns "" / whitespace into null so optional text fields are stored as empty. */
export const blankToNull = (v: string): string | null => (v.trim() === "" ? null : v.trim());

/** "(555) 123-4567" -> "tel:5551234567" (keeps a leading +). */
export function telHref(phone: string): string {
  const trimmed = phone.trim();
  return `tel:${trimmed.startsWith("+") ? "+" : ""}${trimmed.replace(/\D/g, "")}`;
}

/** Adds https:// when a website was typed without a scheme. */
export function websiteHref(site: string): string {
  const s = site.trim();
  return /^https?:\/\//i.test(s) ? s : `https://${s}`;
}
