// IssueFilter evaluation, done in TypeScript over the household's issues (derived fields like
// `blocked` don't exist in SQL).
import { issueKey, type IssueFilter, type IssueStatus, type IssueWithMeta } from "@/lib/types";

const READY_STATUSES: IssueStatus[] = ["backlog", "todo"];

/** "Ready to work": backlog/todo, not blocked, not on hold, and not an epic (epics are containers). */
export function isReady(
  issue: Pick<IssueWithMeta, "status" | "blocked" | "onHold" | "type">,
): boolean {
  return (
    READY_STATUSES.includes(issue.status) &&
    !issue.blocked &&
    !issue.onHold &&
    issue.type !== "epic"
  );
}

/**
 * Semantics:
 *  - status/type: issue must be in the list (an empty list means "no constraint").
 *  - roomId/vendorId/assigneeId: exact match.
 *  - parentId: undefined = any, null = top level only, string = direct children of that issue.
 *  - blocked / ready: boolean must match (true = only blocked/ready, false = only not).
 *  - search: case-insensitive match on title, description, or key ("HP-12" or "12").
 */
export function matchesFilter(issue: IssueWithMeta, filter: IssueFilter = {}): boolean {
  if (filter.status?.length && !filter.status.includes(issue.status)) return false;
  if (filter.type?.length && !filter.type.includes(issue.type)) return false;
  if (filter.roomId !== undefined && issue.roomId !== filter.roomId) return false;
  if (filter.vendorId !== undefined && issue.vendorId !== filter.vendorId) return false;
  if (filter.assigneeId !== undefined && issue.assigneeId !== filter.assigneeId) return false;
  if (filter.parentId !== undefined && issue.parentId !== filter.parentId) return false;
  if (filter.blocked !== undefined && issue.blocked !== filter.blocked) return false;
  if (filter.ready !== undefined && isReady(issue) !== filter.ready) return false;
  if (filter.search !== undefined && filter.search.trim() !== "") {
    if (!matchesSearch(issue, filter.search)) return false;
  }
  return true;
}

function matchesSearch(issue: IssueWithMeta, raw: string): boolean {
  const q = raw.trim().toLowerCase();
  const key = issueKey(issue.key).toLowerCase();
  if (key === q || String(issue.key) === q) return true;
  return (
    issue.title.toLowerCase().includes(q) ||
    (issue.description?.toLowerCase().includes(q) ?? false) ||
    key.includes(q)
  );
}
