// Critical path: the longest chain of open "blocks" dependencies, weighted by estimated duration.
import type { Issue, IssueLink } from "@/lib/types";
import { durationDays, isOpen } from "./state";

export interface CriticalPath {
  /** Issue ids from first (no open blockers) to last. Empty if there are no open issues. */
  ids: string[];
  /** Link ids between consecutive path nodes. */
  linkIds: string[];
  /** Sum of durationDays over the path (missing estimates count as 1 day). */
  totalDays: number;
  /**
   * Issues that sit on (or behind) a cycle and so couldn't be ordered. The server rejects cycles,
   * so this should always be empty; it's reported rather than looping forever.
   */
  cycleIds: string[];
}

/**
 * Topological sort (Kahn) over open issues and the "blocks" links between them, then the
 * longest weighted path. Closed issues no longer block anything, so they and their edges are
 * ignored. Epics are ignored too: they're containers, not work. Ties go to the issue that comes
 * first in `issues`, so results are stable.
 */
export function criticalPath(
  issues: Pick<Issue, "id" | "status" | "type" | "estDurationDays">[],
  links: IssueLink[],
): CriticalPath {
  const open = issues.filter((i) => i.type !== "epic" && isOpen(i.status));
  const order = new Map(open.map((i, idx) => [i.id, idx]));
  const weight = new Map(open.map((i) => [i.id, durationDays(i)]));

  const out = new Map<string, { to: string; linkId: string }[]>();
  const indegree = new Map(open.map((i) => [i.id, 0]));
  const seen = new Set<string>();
  for (const l of links) {
    if (l.type !== "blocks" || l.sourceId === l.targetId) continue;
    if (!order.has(l.sourceId) || !order.has(l.targetId)) continue;
    const pair = `${l.sourceId}->${l.targetId}`;
    if (seen.has(pair)) continue;
    seen.add(pair);
    const list = out.get(l.sourceId);
    const edge = { to: l.targetId, linkId: l.id };
    if (list) list.push(edge);
    else out.set(l.sourceId, [edge]);
    indegree.set(l.targetId, indegree.get(l.targetId)! + 1);
  }

  // dist = longest weighted path ending at (and including) the node.
  const dist = new Map<string, number>();
  const prev = new Map<string, { from: string; linkId: string }>();
  const queue = open.filter((i) => indegree.get(i.id) === 0).map((i) => i.id);
  for (const id of queue) dist.set(id, weight.get(id)!);

  const processed = new Set<string>();
  // `queue` grows as we go; a plain index keeps this O(V + E).
  for (let head = 0; head < queue.length; head++) {
    const u = queue[head];
    processed.add(u);
    for (const { to, linkId } of out.get(u) ?? []) {
      const candidate = dist.get(u)! + weight.get(to)!;
      const current = dist.get(to);
      if (current === undefined || candidate > current) {
        dist.set(to, candidate);
        prev.set(to, { from: u, linkId });
      }
      const d = indegree.get(to)! - 1;
      indegree.set(to, d);
      if (d === 0) queue.push(to);
    }
  }

  const cycleIds = open.filter((i) => !processed.has(i.id)).map((i) => i.id);

  let end: string | null = null;
  for (const i of open) {
    if (!processed.has(i.id)) continue;
    if (end === null || dist.get(i.id)! > dist.get(end)!) end = i.id;
  }
  if (end === null) return { ids: [], linkIds: [], totalDays: 0, cycleIds };

  const ids = [end];
  const linkIds: string[] = [];
  for (let step = prev.get(end); step; step = prev.get(step.from)) {
    ids.push(step.from);
    linkIds.push(step.linkId);
  }
  ids.reverse();
  linkIds.reverse();
  return { ids, linkIds, totalDays: dist.get(end)!, cycleIds };
}
