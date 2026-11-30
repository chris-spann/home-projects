// Test-only builders for IssueWithMeta rows.
import type { IssueWithMeta } from "@/lib/types";

export function makeIssue(overrides: Partial<IssueWithMeta> = {}): IssueWithMeta {
  const id = overrides.id ?? "i1";
  return {
    id,
    key: 1,
    type: "task",
    parentId: null,
    title: `Issue ${id}`,
    description: null,
    status: "todo",
    priority: "medium",
    rank: "a0",
    roomId: null,
    vendorId: null,
    assigneeId: null,
    startDate: null,
    dueDate: null,
    estCostCents: null,
    actualCostCents: null,
    estDurationDays: null,
    onHold: false,
    onHoldReason: null,
    recurrenceDays: null,
    recurrenceAnchor: null,
    recurrenceSeriesId: null,
    createdBy: null,
    completedAt: null,
    createdAt: "2026-11-01T00:00:00.000Z",
    updatedAt: "2026-11-01T00:00:00.000Z",
    blocked: false,
    openBlockerIds: [],
    blockingIds: [],
    childCount: 0,
    doneChildCount: 0,
    rollup: { estCents: 0, actualCents: 0, varianceCents: 0 },
    roomName: null,
    vendorName: null,
    assigneeName: null,
    ...overrides,
  };
}
