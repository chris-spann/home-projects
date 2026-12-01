import { describe, expect, it } from "vitest";
import type { IssueWithMeta } from "@/lib/types";
import { SECTION_COLORS } from "@/lib/ui";
import {
  NO_PROJECT_ID,
  buildProjectTree,
  compareDue,
  compareRank,
  expandableIds,
  type TreeNode,
} from "./tree";

let nextKey = 1;
function issue(over: Partial<IssueWithMeta> & { id: string }): IssueWithMeta {
  return {
    key: nextKey++,
    type: "task",
    parentId: null,
    title: over.id,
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
    createdAt: "2026-11-01T00:00:00Z",
    updatedAt: "2026-11-01T00:00:00Z",
    blocked: false,
    openBlockerIds: [],
    blockingIds: [],
    childCount: 0,
    doneChildCount: 0,
    rollup: { estCents: 0, actualCents: 0, varianceCents: 0 },
    progressPct: 0,
    progressFromChildren: false,
    noteCount: 0,
    roomName: null,
    vendorName: null,
    assigneeName: null,
    slug: null,
    ...over,
  };
}

const ids = (nodes: TreeNode[]) => nodes.map((n) => n.issue.id);

describe("buildProjectTree", () => {
  it("nests tasks under epics and subtasks under tasks", () => {
    const { groups } = buildProjectTree([
      issue({ id: "kitchen", type: "epic", rank: "a0" }),
      issue({ id: "cabinets", parentId: "kitchen", rank: "a1" }),
      issue({ id: "hinges", type: "subtask", parentId: "cabinets", rank: "a2" }),
    ]);
    expect(groups).toHaveLength(1);
    expect(groups[0].epic?.id).toBe("kitchen");
    expect(ids(groups[0].nodes)).toEqual(["cabinets"]);
    expect(groups[0].nodes[0].depth).toBe(0);
    expect(ids(groups[0].nodes[0].children)).toEqual(["hinges"]);
    expect(groups[0].nodes[0].children[0].depth).toBe(1);
  });

  it("orders epics and children by rank using code-unit comparison", () => {
    // fractional-indexing keys: uppercase sorts before lowercase.
    const { groups } = buildProjectTree([
      issue({ id: "e2", type: "epic", rank: "a1" }),
      issue({ id: "e1", type: "epic", rank: "Zz" }),
      issue({ id: "t-b", parentId: "e1", rank: "a0V" }),
      issue({ id: "t-a", parentId: "e1", rank: "a0" }),
      issue({ id: "t-c", parentId: "e1", rank: "b0" }),
    ]);
    expect(groups.map((g) => g.id)).toEqual(["e1", "e2"]);
    expect(ids(groups[0].nodes)).toEqual(["t-a", "t-b", "t-c"]);
  });

  it("puts closed epics after open ones", () => {
    const { groups } = buildProjectTree([
      issue({ id: "done-epic", type: "epic", rank: "a0", status: "done" }),
      issue({ id: "open-epic", type: "epic", rank: "a5" }),
    ]);
    expect(groups.map((g) => g.id)).toEqual(["open-epic", "done-epic"]);
  });

  it("collects loose tasks and orphans into a trailing No project group", () => {
    const { groups } = buildProjectTree([
      issue({ id: "loose", rank: "a3" }),
      issue({ id: "epic", type: "epic", rank: "a0" }),
      issue({ id: "orphan-sub", type: "subtask", parentId: "missing-task", rank: "a1" }),
      issue({ id: "orphan-task", parentId: "missing-epic", rank: "a2" }),
    ]);
    expect(groups.map((g) => g.id)).toEqual(["epic", NO_PROJECT_ID]);
    const none = groups[1];
    expect(none.epic).toBeNull();
    expect(ids(none.nodes)).toEqual(["orphan-sub", "orphan-task", "loose"]);
  });

  it("omits the No project group when every task belongs to an epic", () => {
    const { groups } = buildProjectTree([
      issue({ id: "epic", type: "epic" }),
      issue({ id: "t", parentId: "epic" }),
    ]);
    expect(groups.map((g) => g.id)).toEqual(["epic"]);
  });

  it("survives parent cycles without dropping or duplicating issues", () => {
    const { groups } = buildProjectTree([
      issue({ id: "a", parentId: "b", rank: "a0" }),
      issue({ id: "b", parentId: "a", rank: "a1" }),
    ]);
    const seen: string[] = [];
    const visit = (nodes: TreeNode[]) =>
      nodes.forEach((n) => {
        seen.push(n.issue.id);
        visit(n.children);
      });
    groups.forEach((g) => visit(g.nodes));
    expect(seen.sort()).toEqual(["a", "b"]);
  });

  it("computes progress, open-task badge and blocked counts over descendants", () => {
    const { groups } = buildProjectTree([
      issue({ id: "e", type: "epic" }),
      issue({ id: "t1", parentId: "e", status: "done", rank: "a1", progressPct: 100 }),
      issue({ id: "t2", parentId: "e", rank: "a2", blocked: true, progressPct: 50 }),
      issue({ id: "t3", parentId: "e", rank: "a3", status: "wont_do" }),
      issue({ id: "s1", type: "subtask", parentId: "t2", status: "done", rank: "a4" }),
      issue({ id: "s2", type: "subtask", parentId: "t2", rank: "a5", blocked: true, onHold: true }),
      // A blocked-but-closed item no longer counts as blocked.
      issue({ id: "s3", type: "subtask", parentId: "t1", status: "done", blocked: true }),
    ]);
    const s = groups[0].stats;
    expect(s.total).toBe(5); // wont_do excluded
    expect(s.done).toBe(3);
    // Average of the top-level tasks' own progress (100 and 50; won't-do ignored).
    expect(s.progressPct).toBe(75);
    expect(s.openTasks).toBe(1); // only t2 among top-level tasks
    expect(s.blocked).toBe(2);
    expect(s.onHold).toBe(1);
  });

  it("reports 0% progress for an empty project", () => {
    const { groups } = buildProjectTree([issue({ id: "e", type: "epic" })]);
    expect(groups[0].stats).toMatchObject({ total: 0, done: 0, progressPct: 0, openTasks: 0 });
  });

  it("uses the epic's rollup, sums loose rollups, and totals without double counting", () => {
    const { groups, summary } = buildProjectTree([
      issue({
        id: "e",
        type: "epic",
        rollup: { estCents: 50_000, actualCents: 60_000, varianceCents: 10_000 },
      }),
      issue({
        id: "t",
        parentId: "e",
        rollup: { estCents: 50_000, actualCents: 60_000, varianceCents: 10_000 },
      }),
      issue({
        id: "loose1",
        rollup: { estCents: 10_000, actualCents: 8_000, varianceCents: -2_000 },
      }),
      issue({ id: "loose2", rollup: { estCents: 5_000, actualCents: 0, varianceCents: 0 } }),
    ]);
    expect(groups[0].stats.rollup).toEqual({
      estCents: 50_000,
      actualCents: 60_000,
      varianceCents: 10_000,
    });
    expect(groups[1].stats.rollup).toEqual({
      estCents: 15_000,
      actualCents: 8_000,
      varianceCents: -2_000,
    });
    expect(summary).toMatchObject({
      estCents: 65_000,
      actualCents: 68_000,
      varianceCents: 8_000,
    });
  });

  it("counts open and blocked items excluding epics", () => {
    const { summary } = buildProjectTree([
      issue({ id: "e", type: "epic", blocked: true }),
      issue({ id: "t1", parentId: "e", blocked: true }),
      issue({ id: "t2", parentId: "e", status: "done" }),
      issue({ id: "t3" }),
    ]);
    expect(summary.openItems).toBe(2);
    expect(summary.blockedItems).toBe(1);
  });

  it("colours epics by room colour, falling back to section colours", () => {
    const { groups } = buildProjectTree(
      [
        issue({ id: "e1", type: "epic", rank: "a0", roomId: "r1" }),
        issue({ id: "e2", type: "epic", rank: "a1", roomId: "r2" }),
        issue({ id: "e3", type: "epic", rank: "a2" }),
      ],
      [
        { id: "r1", name: "Kitchen", color: "#123456" },
        { id: "r2", name: "Garage", color: null },
      ],
    );
    expect(groups.map((g) => g.color)).toEqual(["#123456", SECTION_COLORS[1], SECTION_COLORS[2]]);
  });
});

describe("compareRank", () => {
  it("breaks rank ties by key", () => {
    expect(compareRank({ rank: "a0", key: 2 }, { rank: "a0", key: 1 })).toBeGreaterThan(0);
  });
});

describe("expandableIds", () => {
  it("lists every node with children", () => {
    const { groups } = buildProjectTree([
      issue({ id: "e", type: "epic" }),
      issue({ id: "t", parentId: "e" }),
      issue({ id: "s", type: "subtask", parentId: "t" }),
      issue({ id: "leaf", parentId: "e" }),
    ]);
    expect(expandableIds(groups)).toEqual(["t"]);
  });
});

describe("task order", () => {
  const data = () => [
    issue({ id: "yard", type: "epic", rank: "a0" }),
    issue({ id: "seed", parentId: "yard", rank: "a1", dueDate: "2027-10-31" }),
    issue({ id: "undated", parentId: "yard", rank: "a2", dueDate: null }),
    issue({ id: "gutters", parentId: "yard", rank: "a3", dueDate: "2026-12-15" }),
    issue({ id: "leaves", parentId: "yard", rank: "a4", dueDate: "2026-12-20" }),
    issue({ id: "sketch", parentId: "yard", rank: "a5", dueDate: "2026-12-20" }),
    // Subtasks stay in manual order whatever the task order is.
    issue({ id: "s-late", type: "subtask", parentId: "seed", rank: "b0", dueDate: "2027-12-01" }),
    issue({ id: "s-early", type: "subtask", parentId: "seed", rank: "b1", dueDate: "2027-01-01" }),
    // Loose tasks (No project) follow the same order.
    issue({ id: "loose-late", rank: "c0", dueDate: "2027-05-01" }),
    issue({ id: "loose-early", rank: "c1", dueDate: "2027-01-01" }),
  ];

  it("by due date: soonest first, undated last, ties in manual order; subtasks unchanged", () => {
    const { groups } = buildProjectTree(data(), [], { taskOrder: "due" });
    expect(ids(groups[0].nodes)).toEqual(["gutters", "leaves", "sketch", "seed", "undated"]);
    expect(ids(groups[0].nodes.find((n) => n.issue.id === "seed")!.children)).toEqual([
      "s-late",
      "s-early",
    ]);
    expect(groups[1].id).toBe(NO_PROJECT_ID);
    expect(ids(groups[1].nodes)).toEqual(["loose-early", "loose-late"]);
  });

  it("manual (the default) keeps rank order", () => {
    for (const tree of [
      buildProjectTree(data()),
      buildProjectTree(data(), [], { taskOrder: "manual" }),
    ]) {
      expect(ids(tree.groups[0].nodes)).toEqual(["seed", "undated", "gutters", "leaves", "sketch"]);
      expect(ids(tree.groups[1].nodes)).toEqual(["loose-late", "loose-early"]);
    }
  });

  it("compareDue sorts dated before undated and falls back to rank, then key", () => {
    const a = issue({ id: "a", dueDate: "2027-01-01", rank: "z" });
    const b = issue({ id: "b", dueDate: null, rank: "a" });
    const c = issue({ id: "c", dueDate: "2027-01-01", rank: "a" });
    expect([a, b, c].sort(compareDue).map((i) => i.id)).toEqual(["c", "a", "b"]);
  });
});
