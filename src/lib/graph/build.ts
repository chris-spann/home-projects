// Turns issues + links into the subset of nodes/edges the dependency graph shows.
import type { Issue, IssueLink } from "@/lib/types";
import { blockedIds, isOpen, isReady, nodeState, type NodeState } from "./state";

export interface BuildGraphOptions {
  /** Include done / won't-do issues. Default false. */
  showCompleted?: boolean;
  /** Include issues with no visible "blocks" edge. Default false. */
  showUnlinked?: boolean;
  /** Only show descendants of this epic (any depth). null/undefined = everything. */
  epicId?: string | null;
}

export interface GraphNode<T extends Issue = Issue> {
  id: string;
  issue: T;
  state: NodeState;
  blocked: boolean;
  ready: boolean;
}

export interface GraphEdge {
  /** The IssueLink id, so the UI can remove it. */
  id: string;
  source: string;
  target: string;
  /** Source is still open, i.e. this edge is actively blocking its target. */
  active: boolean;
}

export interface BuiltGraph<T extends Issue = Issue> {
  nodes: GraphNode<T>[];
  edges: GraphEdge[];
}

/** Ids of every issue under `rootId` (excluding the root). Safe against parent cycles. */
export function descendantIds(
  issues: Pick<Issue, "id" | "parentId">[],
  rootId: string,
): Set<string> {
  const children = new Map<string, string[]>();
  for (const i of issues) {
    if (!i.parentId) continue;
    const list = children.get(i.parentId);
    if (list) list.push(i.id);
    else children.set(i.parentId, [i.id]);
  }
  const out = new Set<string>();
  const stack = [...(children.get(rootId) ?? [])];
  while (stack.length) {
    const id = stack.pop()!;
    if (out.has(id) || id === rootId) continue;
    out.add(id);
    stack.push(...(children.get(id) ?? []));
  }
  return out;
}

export function buildGraph<T extends Issue>(
  issues: T[],
  links: IssueLink[],
  options: BuildGraphOptions = {},
): BuiltGraph<T> {
  const { showCompleted = false, showUnlinked = false, epicId = null } = options;
  // Blocked-ness is a property of the whole data set, not of what's currently visible:
  // an issue blocked by something in another project is still blocked.
  const blocked = blockedIds(issues, links);
  const scope = epicId ? descendantIds(issues, epicId) : null;

  let candidates = issues.filter(
    (i) => i.type !== "epic" && (!scope || scope.has(i.id)) && (showCompleted || isOpen(i.status)),
  );
  const byId = new Map(candidates.map((i) => [i.id, i]));

  const seen = new Set<string>();
  const edges: GraphEdge[] = [];
  for (const l of links) {
    if (l.type !== "blocks" || l.sourceId === l.targetId) continue;
    const source = byId.get(l.sourceId);
    if (!source || !byId.has(l.targetId)) continue;
    const pair = `${l.sourceId}->${l.targetId}`;
    if (seen.has(pair)) continue;
    seen.add(pair);
    edges.push({ id: l.id, source: l.sourceId, target: l.targetId, active: isOpen(source.status) });
  }

  if (!showUnlinked) {
    const linked = new Set(edges.flatMap((e) => [e.source, e.target]));
    candidates = candidates.filter((i) => linked.has(i.id));
  }

  return {
    nodes: candidates.map((issue) => {
      const b = blocked.has(issue.id);
      return {
        id: issue.id,
        issue,
        blocked: b,
        state: nodeState(issue, b),
        ready: isReady(issue, b),
      };
    }),
    edges,
  };
}
