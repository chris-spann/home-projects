// Client-side filtering/sorting for the issues list. The household has at most a few hundred
// issues, so the page loads them all once (rank order) and narrows here; this keeps status
// counts and drag-reorder neighbours computed against the same full list.
import {
  CLOSED_STATUSES,
  ISSUE_STATUSES,
  issueKey,
  type Issue,
  type IssueStatus,
  type IssueWithMeta,
  type Priority,
} from "@/lib/types";
import type { ListParams, SortKey } from "./params";

export const isClosed = (status: IssueStatus) => CLOSED_STATUSES.includes(status);

/** "Ready to work": status todo/backlog, not blocked, not on hold. Mirrors IssueFilter.ready. */
export function isReady(issue: IssueWithMeta): boolean {
  return (issue.status === "todo" || issue.status === "backlog") && !issue.blocked && !issue.onHold;
}

/** Matches title, description, or key ("HP-12", "hp12", "12"). */
export function matchesSearch(
  issue: Pick<Issue, "key" | "title" | "description">,
  q: string,
): boolean {
  const needle = q.trim().toLowerCase();
  if (!needle) return true;
  const keyMatch = /^(?:hp-?)?(\d+)$/.exec(needle);
  if (keyMatch && Number(keyMatch[1]) === issue.key) return true;
  return (
    issue.title.toLowerCase().includes(needle) ||
    (issue.description ?? "").toLowerCase().includes(needle) ||
    issueKey(issue.key).toLowerCase() === needle
  );
}

export type StatusCounts = Record<IssueStatus | "all", number>;

export function applyListFilters(
  issues: IssueWithMeta[],
  p: ListParams,
): { rows: IssueWithMeta[]; counts: StatusCounts } {
  const base = issues.filter(
    (i) =>
      (p.view !== "ready" || isReady(i)) &&
      (p.view !== "blocked" || i.blocked) &&
      (!p.roomId || i.roomId === p.roomId) &&
      (!p.assigneeId || i.assigneeId === p.assigneeId) &&
      (!p.type || i.type === p.type) &&
      matchesSearch(i, p.q),
  );

  const counts = { all: 0 } as StatusCounts;
  for (const s of ISSUE_STATUSES) counts[s.value] = 0;
  for (const i of base) {
    counts[i.status]++;
    if (p.showDone || !isClosed(i.status)) counts.all++;
  }

  // Picking a closed status pill explicitly shows those rows even with "show done" off.
  const rows = p.status
    ? base.filter((i) => i.status === p.status)
    : base.filter((i) => p.showDone || !isClosed(i.status));

  return { rows: sortIssues(rows, p.sort), counts };
}

const PRIORITY_ORDER: Record<Priority, number> = { urgent: 0, high: 1, medium: 2, low: 3 };

/** Fractional-index ranks compare by code unit, not locale. */
export const compareRank = (a: { rank: string }, b: { rank: string }) =>
  a.rank < b.rank ? -1 : a.rank > b.rank ? 1 : 0;

export function sortIssues<T extends Issue>(list: T[], key: SortKey): T[] {
  const out = [...list];
  switch (key) {
    case "rank":
      return out.sort(compareRank);
    case "priority":
      return out.sort(
        (a, b) => PRIORITY_ORDER[a.priority] - PRIORITY_ORDER[b.priority] || compareRank(a, b),
      );
    case "due":
      // Soonest first; undated issues sink to the bottom.
      return out.sort((a, b) => {
        if (a.dueDate === b.dueDate) return compareRank(a, b);
        if (!a.dueDate) return 1;
        if (!b.dueDate) return -1;
        return a.dueDate < b.dueDate ? -1 : 1;
      });
    case "updated":
      return out.sort((a, b) =>
        a.updatedAt === b.updatedAt ? compareRank(a, b) : a.updatedAt < b.updatedAt ? 1 : -1,
      );
  }
}
