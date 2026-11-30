// Recurring maintenance: when an issue with recurrenceDays is completed, the next instance is
// created as a fresh "todo" issue in the same series.
import type { Issue } from "@/lib/types";

const DATE_RE = /^(\d{4})-(\d{2})-(\d{2})$/;

/** Adds days to a "YYYY-MM-DD" date using calendar (UTC) arithmetic, so DST never shifts it. */
export function addDays(date: string, days: number): string {
  const m = DATE_RE.exec(date);
  if (!m) throw new Error(`Invalid date: ${date}`);
  const d = new Date(Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3])));
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

/** The calendar date of `at` in the server's local time zone, as "YYYY-MM-DD". */
export function localDateString(at: Date = new Date()): string {
  const y = at.getFullYear();
  const m = String(at.getMonth() + 1).padStart(2, "0");
  const d = String(at.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

type RecurringLike = Pick<
  Issue,
  "id" | "dueDate" | "recurrenceDays" | "recurrenceAnchor" | "recurrenceSeriesId"
>;

/**
 * Due date of the next instance: (anchor "due" with a due date ? dueDate : completion date)
 * + recurrenceDays. Null when the issue doesn't recur.
 */
export function nextDueDate(issue: RecurringLike, completionDate: string): string | null {
  if (!issue.recurrenceDays || issue.recurrenceDays <= 0) return null;
  const base = issue.recurrenceAnchor === "due" && issue.dueDate ? issue.dueDate : completionDate;
  return addDays(base, issue.recurrenceDays);
}

/** Fields copied onto the next instance. */
export const RECURRENCE_COPIED_FIELDS = [
  "type",
  "title",
  "description",
  "parentId",
  "roomId",
  "vendorId",
  "assigneeId",
  "priority",
  "estCostCents",
  "estDurationDays",
  "recurrenceDays",
  "recurrenceAnchor",
] as const satisfies readonly (keyof Issue)[];

export type NextInstance = Pick<Issue, (typeof RECURRENCE_COPIED_FIELDS)[number]> & {
  status: "todo";
  dueDate: string;
  recurrenceSeriesId: string;
};

/**
 * The next instance of a recurring issue completed on `completionDate`, or null if it doesn't
 * recur. The series id is the original's series id, or the original's own id for the first
 * repetition (the caller should also stamp that series id onto the original).
 */
export function buildNextInstance(
  issue: Pick<Issue, (typeof RECURRENCE_COPIED_FIELDS)[number]> & RecurringLike,
  completionDate: string,
): NextInstance | null {
  const dueDate = nextDueDate(issue, completionDate);
  if (!dueDate) return null;
  const copied = Object.fromEntries(RECURRENCE_COPIED_FIELDS.map((f) => [f, issue[f]])) as Pick<
    Issue,
    (typeof RECURRENCE_COPIED_FIELDS)[number]
  >;
  return {
    ...copied,
    status: "todo",
    dueDate,
    recurrenceSeriesId: issue.recurrenceSeriesId ?? issue.id,
  };
}
