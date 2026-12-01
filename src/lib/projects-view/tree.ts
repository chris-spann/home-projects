// Pure helpers for the /projects view: turn the flat, rank-ordered issue list into
// Epic -> Task -> Subtask trees with per-project stats. No React, no server imports.
import { CLOSED_STATUSES } from "@/lib/types";
import type { CostRollup, IssueStatus, IssueWithMeta, Room } from "@/lib/types";
import { SECTION_COLORS } from "@/lib/ui";

export interface TreeNode {
  issue: IssueWithMeta;
  /** 0 = top level inside its group (a task under an epic, or a loose task). */
  depth: number;
  children: TreeNode[];
}

export interface GroupStats {
  /** Descendants that count toward progress (everything except "won't do"). */
  total: number;
  done: number;
  /** 0–100, rounded down so a project never reads 100% until it is. */
  progressPct: number;
  /** Top-level tasks in the group that are still open (the header badge). */
  openTasks: number;
  /** Open descendants that are blocked. */
  blocked: number;
  /** Open descendants that are on hold. */
  onHold: number;
  rollup: CostRollup;
}

export interface ProjectGroup {
  /** Epic id, or NO_PROJECT_ID for the loose-task group. */
  id: string;
  epic: IssueWithMeta | null;
  color: string;
  nodes: TreeNode[];
  stats: GroupStats;
}

export interface ProjectsSummary {
  estCents: number;
  actualCents: number;
  varianceCents: number;
  /** Open tasks and subtasks (epics excluded). */
  openItems: number;
  /** Open tasks and subtasks that are blocked. */
  blockedItems: number;
}

export interface ProjectTree {
  groups: ProjectGroup[];
  summary: ProjectsSummary;
}

export const NO_PROJECT_ID = "none";
export const NO_PROJECT_COLOR = "#7a7469"; // --muted

export const isClosed = (status: IssueStatus) => CLOSED_STATUSES.includes(status);

/**
 * Fractional-indexing keys sort by plain code-unit comparison; localeCompare would
 * mis-order mixed-case keys. Ties fall back to the issue key so order is stable.
 */
export function compareRank(
  a: Pick<IssueWithMeta, "rank" | "key">,
  b: Pick<IssueWithMeta, "rank" | "key">,
) {
  if (a.rank < b.rank) return -1;
  if (a.rank > b.rank) return 1;
  return a.key - b.key;
}

/** How each project's tasks are listed: soonest due date first, or the manual (drag) order. */
export type TaskOrder = "due" | "manual";

/** Soonest due date first; undated items sink to the bottom; ties keep the manual order. */
export function compareDue(
  a: Pick<IssueWithMeta, "dueDate" | "rank" | "key">,
  b: Pick<IssueWithMeta, "dueDate" | "rank" | "key">,
) {
  if (a.dueDate !== b.dueDate) {
    if (!a.dueDate) return 1;
    if (!b.dueDate) return -1;
    return a.dueDate < b.dueDate ? -1 : 1;
  }
  return compareRank(a, b);
}

const emptyRollup = (): CostRollup => ({ estCents: 0, actualCents: 0, varianceCents: 0 });

function addRollup(into: CostRollup, r: CostRollup) {
  into.estCents += r.estCents;
  into.actualCents += r.actualCents;
  into.varianceCents += r.varianceCents;
}

function walk(nodes: TreeNode[], visit: (n: TreeNode) => void) {
  for (const n of nodes) {
    visit(n);
    walk(n.children, visit);
  }
}

function statsFor(nodes: TreeNode[], rollup: CostRollup): GroupStats {
  let total = 0;
  let done = 0;
  let blocked = 0;
  let onHold = 0;
  walk(nodes, ({ issue }) => {
    if (issue.status !== "wont_do") total++;
    if (issue.status === "done") done++;
    if (!isClosed(issue.status)) {
      if (issue.blocked) blocked++;
      if (issue.onHold) onHold++;
    }
  });
  return {
    total,
    done,
    // Average of each top-level item's own progress (slider, or its subtasks' average), so a
    // half-finished task counts as half — the same number the project page shows.
    progressPct: (() => {
      const counted = nodes.filter((n) => n.issue.status !== "wont_do");
      if (counted.length === 0) return 0;
      const sum = counted.reduce((acc, n) => acc + n.issue.progressPct, 0);
      return Math.round(sum / counted.length);
    })(),
    openTasks: nodes.filter((n) => !isClosed(n.issue.status)).length,
    blocked,
    onHold,
    rollup,
  };
}

/**
 * Builds one group per epic plus a trailing "No project" group for top-level tasks
 * and orphans (issues whose parent isn't in the list). Open epics come first in rank
 * order, then closed ones. Each group's top-level tasks follow `taskOrder` (by due date,
 * or rank); subtasks are rank-ordered.
 */
export function buildProjectTree(
  issues: IssueWithMeta[],
  rooms: Room[] = [],
  { taskOrder = "manual" }: { taskOrder?: TaskOrder } = {},
): ProjectTree {
  const compareTasks = taskOrder === "due" ? compareDue : compareRank;
  const byId = new Map(issues.map((i) => [i.id, i]));
  const childrenOf = new Map<string, IssueWithMeta[]>();
  const roots: IssueWithMeta[] = [];

  for (const issue of issues) {
    const parentId = issue.parentId;
    if (parentId && parentId !== issue.id && byId.has(parentId)) {
      const list = childrenOf.get(parentId) ?? [];
      list.push(issue);
      childrenOf.set(parentId, list);
    } else {
      roots.push(issue);
    }
  }

  // Guard against parent cycles in bad data: each issue is placed at most once.
  const placed = new Set<string>();
  const build = (issue: IssueWithMeta, depth: number): TreeNode => {
    placed.add(issue.id);
    const kids = (childrenOf.get(issue.id) ?? [])
      .filter((c) => !placed.has(c.id))
      .sort(compareRank)
      .map((c) => build(c, depth + 1));
    return { issue, depth, children: kids };
  };

  const sortedRoots = [...roots].sort(compareRank);
  const epics = sortedRoots.filter((r) => r.type === "epic");
  const loose = sortedRoots.filter((r) => r.type !== "epic");

  const roomColor = new Map(rooms.map((r) => [r.id, r.color]));
  const orderedEpics = [
    ...epics.filter((e) => !isClosed(e.status)),
    ...epics.filter((e) => isClosed(e.status)),
  ];

  const groups: ProjectGroup[] = orderedEpics.map((epic, i) => {
    placed.add(epic.id);
    const nodes = (childrenOf.get(epic.id) ?? [])
      .filter((c) => !placed.has(c.id))
      .sort(compareTasks)
      .map((c) => build(c, 0));
    return {
      id: epic.id,
      epic,
      color:
        (epic.roomId && roomColor.get(epic.roomId)) || SECTION_COLORS[i % SECTION_COLORS.length],
      nodes,
      stats: statsFor(nodes, epic.rollup),
    };
  });

  const looseNodes = loose
    .filter((r) => !placed.has(r.id))
    .sort(compareTasks)
    .map((r) => build(r, 0));
  // Anything still unplaced sits on a parent cycle; surface it rather than drop it.
  for (const issue of [...issues].sort(compareRank)) {
    if (!placed.has(issue.id)) looseNodes.push(build(issue, 0));
  }
  if (looseNodes.length > 0) {
    const rollup = emptyRollup();
    for (const n of looseNodes) addRollup(rollup, n.issue.rollup);
    groups.push({
      id: NO_PROJECT_ID,
      epic: null,
      color: NO_PROJECT_COLOR,
      nodes: looseNodes,
      stats: statsFor(looseNodes, rollup),
    });
  }

  const summaryRollup = emptyRollup();
  for (const g of groups) addRollup(summaryRollup, g.stats.rollup);
  const open = issues.filter((i) => i.type !== "epic" && !isClosed(i.status));

  return {
    groups,
    summary: {
      estCents: summaryRollup.estCents,
      actualCents: summaryRollup.actualCents,
      varianceCents: summaryRollup.varianceCents,
      openItems: open.length,
      blockedItems: open.filter((i) => i.blocked).length,
    },
  };
}

/** Ids of every node in the groups that has children (for "expand all"). */
export function expandableIds(groups: ProjectGroup[]): string[] {
  const ids: string[] = [];
  for (const g of groups) walk(g.nodes, (n) => n.children.length > 0 && ids.push(n.issue.id));
  return ids;
}
