// Keeps a project → task → subtask tree's statuses consistent.
//
// Upward (a child changed, was added, moved or deleted): an issue that has children takes the
// status its children imply —
//   • every child closed, at least one Done      → Done
//   • every child Won't Do                        → Won't Do
//   • any child In Progress or Done (work begun)  → In Progress
//   • otherwise (nothing started yet)             → To Do if any child is To Do, else Backlog
// and the change ripples up to the grandparent, stopping as soon as a level doesn't change.
//
// Downward (an issue with children was closed by hand): closing a project or task closes its
// open descendants the same way — Done → all open work Done, Won't Do → all open work Won't Do.
// Reopening a parent by hand leaves its children alone (you may be about to add more work); the
// next change underneath it re-syncs it.
//
// Pure: takes a flat list, returns the status changes to apply. No React, no DB.
import type { IssueStatus } from "@/lib/types";

export interface SyncNode {
  id: string;
  parentId: string | null;
  status: IssueStatus;
}

export interface StatusChange {
  id: string;
  from: IssueStatus;
  to: IssueStatus;
  /** "up": derived from children. "down": cascaded from a closed ancestor. */
  reason: "up" | "down";
}

const CLOSED: ReadonlySet<IssueStatus> = new Set(["done", "wont_do"]);
export const isClosedStatus = (s: IssueStatus) => CLOSED.has(s);

/** The status a parent should have given its children's statuses; null when it has none. */
export function deriveParentStatus(children: readonly IssueStatus[]): IssueStatus | null {
  if (children.length === 0) return null;
  const has = (s: IssueStatus) => children.includes(s);
  if (children.every(isClosedStatus)) return has("done") ? "done" : "wont_do";
  if (has("in_progress") || has("done")) return "in_progress";
  return has("todo") ? "todo" : "backlog";
}

export interface SyncTriggers {
  /** Issues whose own status was just set by hand; if closed, their open descendants follow. */
  cascadeFrom?: string[];
  /** Parents whose children changed (child status/parent changed, child added or removed). */
  recheck?: (string | null | undefined)[];
}

/**
 * Plans every status change needed to bring the tree back in step after a change. `nodes`
 * reflects the state *after* the triggering change. Changes are returned in application order
 * (cascades first, then upward), one entry per issue with its final status.
 */
export function planStatusSync(nodes: readonly SyncNode[], triggers: SyncTriggers): StatusChange[] {
  const status = new Map(nodes.map((n) => [n.id, n.status]));
  const parentOf = new Map(nodes.map((n) => [n.id, n.parentId]));
  const children = new Map<string, string[]>();
  for (const n of nodes) {
    if (!n.parentId || !status.has(n.parentId)) continue;
    const list = children.get(n.parentId) ?? [];
    list.push(n.id);
    children.set(n.parentId, list);
  }

  const original = new Map(status);
  const reason = new Map<string, StatusChange["reason"]>();
  const order: string[] = [];
  const set = (id: string, to: IssueStatus, why: StatusChange["reason"]) => {
    if (status.get(id) === to) return;
    status.set(id, to);
    if (!reason.has(id)) order.push(id);
    reason.set(id, why);
  };

  // 1. Downward: a closed trigger closes its open descendants with the same status.
  const recheck = new Set<string>();
  for (const id of triggers.cascadeFrom ?? []) {
    const s = status.get(id);
    if (!s) continue;
    const parent = parentOf.get(id);
    if (parent) recheck.add(parent);
    if (!isClosedStatus(s)) continue;
    const stack = [...(children.get(id) ?? [])];
    const seen = new Set<string>([id]);
    while (stack.length) {
      const c = stack.pop()!;
      if (seen.has(c)) continue; // corrupt parent loop
      seen.add(c);
      if (!isClosedStatus(status.get(c)!)) set(c, s, "down");
      stack.push(...(children.get(c) ?? []));
    }
  }

  // 2. Upward: re-derive each affected parent and walk toward the root while things change.
  for (const id of triggers.recheck ?? []) if (id) recheck.add(id);
  for (const start of recheck) {
    let id: string | null | undefined = start;
    const seen = new Set<string>();
    while (id && status.has(id) && !seen.has(id)) {
      seen.add(id);
      const kids = children.get(id) ?? [];
      const target = deriveParentStatus(kids.map((k) => status.get(k)!));
      if (!target || target === status.get(id)) break;
      set(id, target, "up");
      id = parentOf.get(id);
    }
  }

  return order
    .filter((id) => status.get(id) !== original.get(id))
    .map((id) => ({ id, from: original.get(id)!, to: status.get(id)!, reason: reason.get(id)! }));
}
