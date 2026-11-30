// Derived per-issue state for the dependency graph. Pure: no React, no server code.
import { CLOSED_STATUSES, type Issue, type IssueLink, type IssueStatus } from "@/lib/types";

/** Visual state of a card, in precedence order (first match wins). */
export type NodeState = "done" | "blocked" | "on_hold" | "in_progress" | "ready";

export const NODE_STATES: { value: NodeState; label: string }[] = [
  { value: "ready", label: "Ready" },
  { value: "in_progress", label: "In progress" },
  { value: "blocked", label: "Blocked" },
  { value: "on_hold", label: "On hold" },
  { value: "done", label: "Done" },
];

export const isClosed = (status: IssueStatus) => CLOSED_STATUSES.includes(status);
export const isOpen = (status: IssueStatus) => !isClosed(status);

/**
 * Ids of issues that have at least one OPEN "blocks" source. Computed from links rather than
 * trusting `IssueWithMeta.blocked`, so the graph logic works on plain issues too.
 * Links pointing at unknown issues are ignored.
 */
export function blockedIds(
  issues: Pick<Issue, "id" | "status">[],
  links: IssueLink[],
): Set<string> {
  const status = new Map(issues.map((i) => [i.id, i.status]));
  const out = new Set<string>();
  for (const l of links) {
    if (l.type !== "blocks") continue;
    const s = status.get(l.sourceId);
    if (s && isOpen(s) && status.has(l.targetId)) out.add(l.targetId);
  }
  return out;
}

/**
 * "Ready to work": not started yet (backlog/todo), not blocked, not on hold.
 * Matches `IssueFilter.ready` so the graph and the list agree on what "ready" means.
 */
export function isReady(issue: Pick<Issue, "status" | "onHold">, blocked: boolean): boolean {
  return (issue.status === "backlog" || issue.status === "todo") && !blocked && !issue.onHold;
}

export function nodeState(issue: Pick<Issue, "status" | "onHold">, blocked: boolean): NodeState {
  if (isClosed(issue.status)) return "done";
  if (blocked) return "blocked";
  if (issue.onHold) return "on_hold";
  if (issue.status === "in_progress") return "in_progress";
  return "ready";
}

/** Weight used for critical-path maths: a positive estimate, otherwise 1 day. */
export function durationDays(issue: Pick<Issue, "estDurationDays">): number {
  const d = issue.estDurationDays;
  return d != null && Number.isFinite(d) && d > 0 ? d : 1;
}
