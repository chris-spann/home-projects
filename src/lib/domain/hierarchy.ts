// Parent/child rules. There are no foreign keys (DSQL), so these run in application code:
//   epic    -> no parent
//   task    -> parent must be an epic (or none)
//   subtask -> parent must be a task (required)
// and the parent chain must never loop back on itself.
import type { IssueType } from "@/lib/types";

type Node = { id: string; type: IssueType; parentId: string | null };

const ALLOWED_PARENT: Record<IssueType, IssueType | null> = {
  epic: null,
  task: "epic",
  subtask: "task",
};
const TYPE_NAME: Record<IssueType, string> = { epic: "project", task: "task", subtask: "subtask" };

/**
 * Validates placing `child` (with its proposed type) under `parentId`. Returns a human-readable
 * error, or null if fine. `byId` is the full issue set (child included, with its CURRENT values).
 */
export function validateParent(
  child: { id: string; type: IssueType },
  parentId: string | null,
  byId: ReadonlyMap<string, Node>,
): string | null {
  if (parentId === null) {
    return child.type === "subtask" ? "A subtask needs a parent task" : null;
  }
  if (parentId === child.id) return "An issue can't be its own parent";
  const parent = byId.get(parentId);
  if (!parent) return "Parent issue not found";
  const allowed = ALLOWED_PARENT[child.type];
  if (allowed === null) return "A project can't have a parent";
  if (parent.type !== allowed) {
    return `A ${TYPE_NAME[child.type]}'s parent must be a ${TYPE_NAME[allowed]}`;
  }
  // Walk up from the parent; reaching the child means the move would create a loop.
  const seen = new Set<string>();
  for (let n: Node | undefined = parent; n; n = n.parentId ? byId.get(n.parentId) : undefined) {
    if (n.id === child.id) return "That would make an issue its own ancestor";
    if (seen.has(n.id)) break; // pre-existing corrupt loop; don't spin
    seen.add(n.id);
  }
  return null;
}

/** Checks existing children are still valid if `issue` becomes `newType`. */
export function validateChildrenForType(
  newType: IssueType,
  children: readonly { type: IssueType }[],
): string | null {
  if (children.length === 0) return null;
  const expected = (Object.keys(ALLOWED_PARENT) as IssueType[]).find(
    (t) => ALLOWED_PARENT[t] === newType,
  );
  if (!expected) return `A ${TYPE_NAME[newType]} can't have children; move them first`;
  if (children.some((c) => c.type !== expected)) {
    return `A ${TYPE_NAME[newType]} can only contain ${TYPE_NAME[expected]}s; move its children first`;
  }
  return null;
}

/** Ancestors from the root down to the direct parent. */
export function ancestorsOf<T extends Node>(id: string, byId: ReadonlyMap<string, T>): T[] {
  const out: T[] = [];
  const seen = new Set<string>([id]);
  let parentId = byId.get(id)?.parentId ?? null;
  while (parentId && !seen.has(parentId)) {
    const p = byId.get(parentId);
    if (!p) break;
    out.unshift(p);
    seen.add(p.id);
    parentId = p.parentId;
  }
  return out;
}

/** All descendant ids (not including `id`), depth-first. */
export function descendantIdsOf(id: string, issues: readonly Node[]): string[] {
  const children = new Map<string, string[]>();
  for (const i of issues) {
    if (!i.parentId) continue;
    const list = children.get(i.parentId);
    if (list) list.push(i.id);
    else children.set(i.parentId, [i.id]);
  }
  const out: string[] = [];
  const seen = new Set<string>([id]);
  const stack = [...(children.get(id) ?? [])];
  while (stack.length > 0) {
    const n = stack.pop()!;
    if (seen.has(n)) continue;
    seen.add(n);
    out.push(n);
    stack.push(...(children.get(n) ?? []));
  }
  return out;
}
