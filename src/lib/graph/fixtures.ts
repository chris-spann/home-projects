// Test helpers for the graph logic (imported only by *.test.ts).
import type { Issue, IssueLink, LinkType } from "@/lib/types";

export function issue(id: string, overrides: Partial<Issue> = {}): Issue {
  return {
    id,
    key: Number(id.replace(/\D/g, "")) || 1,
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
    progress: null,
    onHold: false,
    onHoldReason: null,
    recurrenceDays: null,
    recurrenceAnchor: null,
    recurrenceSeriesId: null,
    createdBy: null,
    completedAt: null,
    createdAt: "2026-11-01T00:00:00.000Z",
    updatedAt: "2026-11-01T00:00:00.000Z",
    ...overrides,
  };
}

/** blocks("a", "b") → a blocks b. */
export function blocks(sourceId: string, targetId: string, type: LinkType = "blocks"): IssueLink {
  return {
    id: `${sourceId}>${targetId}${type === "blocks" ? "" : `:${type}`}`,
    sourceId,
    targetId,
    type,
  };
}
