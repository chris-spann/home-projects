import { describe, expect, it } from "vitest";
import type { IssueStatus } from "@/lib/types";
import { deriveParentStatus, planStatusSync, type SyncNode } from "./status-sync";

const n = (id: string, parentId: string | null, status: IssueStatus): SyncNode => ({
  id,
  parentId,
  status,
});

/** Final status of every node after applying the plan. */
function apply(nodes: SyncNode[], plan: ReturnType<typeof planStatusSync>) {
  const out = Object.fromEntries(nodes.map((x) => [x.id, x.status]));
  for (const c of plan) out[c.id] = c.to;
  return out;
}

describe("deriveParentStatus", () => {
  it.each<[IssueStatus[], IssueStatus | null]>([
    [[], null],
    [["backlog"], "backlog"],
    [["backlog", "backlog"], "backlog"],
    [["backlog", "todo"], "todo"],
    [["todo", "todo"], "todo"],
    [["todo", "in_progress"], "in_progress"],
    [["backlog", "in_progress"], "in_progress"],
    // Some work finished, some not started: the parent is under way.
    [["done", "todo"], "in_progress"],
    [["done", "backlog"], "in_progress"],
    [["done", "in_progress"], "in_progress"],
    // Dropped work doesn't count as started.
    [["wont_do", "todo"], "todo"],
    [["wont_do", "backlog"], "backlog"],
    [["wont_do", "in_progress"], "in_progress"],
    // Everything closed.
    [["done"], "done"],
    [["done", "done"], "done"],
    [["done", "wont_do"], "done"],
    [["wont_do"], "wont_do"],
    [["wont_do", "wont_do"], "wont_do"],
  ])("%j → %s", (children, expected) => {
    expect(deriveParentStatus(children)).toBe(expected);
  });
});

describe("planStatusSync — upward", () => {
  it("starts the task and the project when a subtask starts", () => {
    const nodes = [
      n("p", null, "todo"),
      n("t", "p", "todo"),
      n("s1", "t", "in_progress"), // just changed
      n("s2", "t", "todo"),
      n("t2", "p", "todo"),
    ];
    const plan = planStatusSync(nodes, { recheck: ["t"] });
    expect(plan).toEqual([
      { id: "t", from: "todo", to: "in_progress", reason: "up" },
      { id: "p", from: "todo", to: "in_progress", reason: "up" },
    ]);
  });

  it("finishes the task when its last subtask is done, and the project when its last task is", () => {
    const nodes = [
      n("p", null, "in_progress"),
      n("t1", "p", "done"),
      n("t2", "p", "in_progress"),
      n("s1", "t2", "done"),
      n("s2", "t2", "done"), // just changed
    ];
    expect(apply(nodes, planStatusSync(nodes, { recheck: ["t2"] }))).toMatchObject({
      t2: "done",
      p: "done",
    });
  });

  it("keeps the project in progress while other tasks are still open", () => {
    const nodes = [
      n("p", null, "in_progress"),
      n("t1", "p", "todo"),
      n("t2", "p", "in_progress"),
      n("s", "t2", "done"), // just changed
    ];
    const out = apply(nodes, planStatusSync(nodes, { recheck: ["t2"] }));
    expect(out).toMatchObject({ t2: "done", p: "in_progress" });
  });

  it("reopens a done task and project when a subtask is reopened", () => {
    const nodes = [
      n("p", null, "done"),
      n("t", "p", "done"),
      n("s1", "t", "done"),
      n("s2", "t", "todo"), // reopened
    ];
    expect(apply(nodes, planStatusSync(nodes, { recheck: ["t"] }))).toMatchObject({
      t: "in_progress", // one subtask is still done, so work has begun
      p: "in_progress",
    });
  });

  it("drops a parent back to To Do / Backlog when nothing under it is started any more", () => {
    const nodes = [n("p", null, "in_progress"), n("t", "p", "todo"), n("t2", "p", "backlog")];
    expect(apply(nodes, planStatusSync(nodes, { recheck: ["p"] })).p).toBe("todo");
    const backlog = [n("p", null, "in_progress"), n("t", "p", "backlog")];
    expect(apply(backlog, planStatusSync(backlog, { recheck: ["p"] })).p).toBe("backlog");
  });

  it("marks a parent won't-do when everything under it was dropped", () => {
    const nodes = [n("p", null, "todo"), n("t1", "p", "wont_do"), n("t2", "p", "wont_do")];
    expect(planStatusSync(nodes, { recheck: ["p"] })).toEqual([
      { id: "p", from: "todo", to: "wont_do", reason: "up" },
    ]);
  });

  it("treats done + won't-do as done", () => {
    const nodes = [n("p", null, "in_progress"), n("t1", "p", "done"), n("t2", "p", "wont_do")];
    expect(apply(nodes, planStatusSync(nodes, { recheck: ["p"] })).p).toBe("done");
  });

  it("stops climbing as soon as a level is already in step", () => {
    const nodes = [
      n("p", null, "todo"), // would be wrong to touch: t didn't change
      n("t", "p", "in_progress"),
      n("s1", "t", "in_progress"),
      n("s2", "t", "todo"),
      n("t2", "p", "todo"),
    ];
    expect(planStatusSync(nodes, { recheck: ["t"] })).toEqual([]);
  });

  it("re-derives a parent after a child is added (a new to-do reopens a finished task)", () => {
    const nodes = [n("p", null, "done"), n("t", "p", "done"), n("new", "p", "todo")];
    expect(apply(nodes, planStatusSync(nodes, { recheck: ["p"] })).p).toBe("in_progress");
  });

  it("re-derives a parent after a child is deleted", () => {
    // The only open task was removed; the remaining one is done.
    const nodes = [n("p", null, "in_progress"), n("t", "p", "done")];
    expect(apply(nodes, planStatusSync(nodes, { recheck: ["p"] })).p).toBe("done");
  });

  it("re-derives both the old and the new parent when a child moves", () => {
    const nodes = [
      n("a", null, "in_progress"),
      n("a1", "a", "done"),
      n("b", null, "done"),
      n("b1", "b", "done"),
      n("moved", "b", "in_progress"), // moved from a to b
    ];
    const out = apply(nodes, planStatusSync(nodes, { recheck: ["a", "b"] }));
    expect(out).toMatchObject({ a: "done", b: "in_progress" });
  });

  it("leaves childless parents and missing ids alone", () => {
    const nodes = [n("solo", null, "todo")];
    expect(planStatusSync(nodes, { recheck: ["solo", "ghost", null, undefined] })).toEqual([]);
  });

  it("survives corrupt parent loops", () => {
    const nodes = [n("a", "b", "todo"), n("b", "a", "in_progress")];
    expect(() => planStatusSync(nodes, { recheck: ["a", "b"], cascadeFrom: ["a"] })).not.toThrow();
  });
});

describe("planStatusSync — downward", () => {
  it("closing a project as done finishes all its open work, at every level", () => {
    const nodes = [
      n("p", null, "done"), // set by hand
      n("t1", "p", "in_progress"),
      n("s1", "t1", "todo"),
      n("s2", "t1", "done"),
      n("t2", "p", "wont_do"),
      n("t3", "p", "backlog"),
    ];
    const plan = planStatusSync(nodes, { cascadeFrom: ["p"] });
    expect(apply(nodes, plan)).toEqual({
      p: "done",
      t1: "done",
      s1: "done",
      s2: "done",
      t2: "wont_do", // already closed: untouched
      t3: "done",
    });
    expect(plan.every((c) => c.reason === "down")).toBe(true);
    expect(plan.map((c) => c.id).sort()).toEqual(["s1", "t1", "t3"]);
  });

  it("dropping a task drops its open subtasks but keeps finished ones", () => {
    const nodes = [n("t", null, "wont_do"), n("s1", "t", "todo"), n("s2", "t", "done")];
    expect(apply(nodes, planStatusSync(nodes, { cascadeFrom: ["t"] }))).toMatchObject({
      s1: "wont_do",
      s2: "done",
    });
  });

  it("reopening a parent by hand leaves its children alone", () => {
    const nodes = [n("p", null, "todo"), n("t", "p", "done")];
    expect(planStatusSync(nodes, { cascadeFrom: ["p"] })).toEqual([]);
  });

  it("a hand-set status on a parent isn't overridden by its own children", () => {
    // Only the trigger's *parent* is re-derived, never the trigger itself.
    const nodes = [n("p", null, "in_progress"), n("t", "p", "todo")];
    expect(planStatusSync(nodes, { cascadeFrom: ["p"] })).toEqual([]);
  });

  it("closing a task cascades down and then updates the project above it", () => {
    const nodes = [
      n("p", null, "in_progress"),
      n("t1", "p", "done"), // set by hand
      n("s", "t1", "in_progress"),
      n("t2", "p", "done"),
    ];
    const plan = planStatusSync(nodes, { cascadeFrom: ["t1"] });
    expect(plan).toEqual([
      { id: "s", from: "in_progress", to: "done", reason: "down" },
      { id: "p", from: "in_progress", to: "done", reason: "up" },
    ]);
  });

  it("finishing a subtask by hand ripples all the way up", () => {
    const nodes = [n("p", null, "in_progress"), n("t", "p", "in_progress"), n("s", "t", "done")];
    expect(apply(nodes, planStatusSync(nodes, { cascadeFrom: ["s"] }))).toEqual({
      p: "done",
      t: "done",
      s: "done",
    });
  });
});
