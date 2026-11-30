// Field diffs for the activity log. Convention (relied on by the UI's activity renderer):
//   "updated" rows: field = the Issue property name (camelCase), old/new = raw strings —
//   enum values as-is, ids as uuids, cents as integer strings, booleans "true"/"false",
//   null as SQL null. The UI resolves ids to names at render time.
import type { Issue } from "@/lib/types";

/** Issue fields tracked in activity (one "updated" row per changed field). */
export const TRACKED_FIELDS = [
  "type",
  "title",
  "description",
  "status",
  "priority",
  "parentId",
  "roomId",
  "vendorId",
  "assigneeId",
  "startDate",
  "dueDate",
  "estCostCents",
  "actualCostCents",
  "estDurationDays",
  "progress",
  "onHold",
  "onHoldReason",
  "recurrenceDays",
  "recurrenceAnchor",
] as const satisfies readonly (keyof Issue)[];

export type TrackedField = (typeof TRACKED_FIELDS)[number];

export interface FieldChange {
  field: TrackedField;
  oldValue: string | null;
  newValue: string | null;
}

export function toActivityString(value: unknown): string | null {
  if (value === null || value === undefined) return null;
  if (typeof value === "boolean") return value ? "true" : "false";
  return String(value);
}

/** One FieldChange per tracked field whose value differs between `before` and `after`. */
export function diffIssue(
  before: Pick<Issue, TrackedField>,
  after: Pick<Issue, TrackedField>,
  display: (field: TrackedField, value: unknown) => string | null = (_f, v) => toActivityString(v),
): FieldChange[] {
  const changes: FieldChange[] = [];
  for (const field of TRACKED_FIELDS) {
    const a = before[field] ?? null;
    const b = after[field] ?? null;
    if (a === b) continue;
    changes.push({ field, oldValue: display(field, a), newValue: display(field, b) });
  }
  return changes;
}
