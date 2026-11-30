import { describe, expect, it } from "vitest";
import { applyListFilters, isReady, matchesSearch, sortIssues } from "./filter";
import { makeIssue } from "./fixtures";
import { DEFAULT_LIST_PARAMS } from "./params";

const issues = [
  makeIssue({ id: "a", key: 1, rank: "a0", status: "todo", title: "Paint hallway", roomId: "r1" }),
  makeIssue({
    id: "b",
    key: 2,
    rank: "a1",
    status: "in_progress",
    assigneeId: "u1",
    blocked: true,
  }),
  makeIssue({ id: "c", key: 3, rank: "a2", status: "done", type: "epic" }),
  makeIssue({ id: "d", key: 12, rank: "a3", status: "backlog", onHold: true }),
  makeIssue({ id: "e", key: 5, rank: "a4", status: "wont_do", description: "Paint the fence" }),
];

const ids = (rows: { id: string }[]) => rows.map((r) => r.id);

describe("matchesSearch", () => {
  it("matches title, description and key", () => {
    expect(matchesSearch(issues[0], "hallway")).toBe(true);
    expect(matchesSearch(issues[4], "FENCE")).toBe(true);
    expect(matchesSearch(issues[3], "HP-12")).toBe(true);
    expect(matchesSearch(issues[3], "hp12")).toBe(true);
    expect(matchesSearch(issues[3], "12")).toBe(true);
    expect(matchesSearch(issues[0], "12")).toBe(false);
    expect(matchesSearch(issues[0], "")).toBe(true);
  });
});

describe("isReady", () => {
  it("requires todo/backlog, unblocked and not on hold", () => {
    expect(isReady(issues[0])).toBe(true);
    expect(isReady(issues[1])).toBe(false); // in progress + blocked
    expect(isReady(issues[3])).toBe(false); // on hold
    expect(isReady(makeIssue({ status: "todo", blocked: true }))).toBe(false);
  });
});

describe("applyListFilters", () => {
  it("hides closed issues by default but counts every status", () => {
    const { rows, counts } = applyListFilters(issues, DEFAULT_LIST_PARAMS);
    expect(ids(rows)).toEqual(["a", "b", "d"]);
    expect(counts).toEqual({ all: 3, backlog: 1, todo: 1, in_progress: 1, done: 1, wont_do: 1 });
  });

  it("shows closed issues with showDone", () => {
    const { rows, counts } = applyListFilters(issues, { ...DEFAULT_LIST_PARAMS, showDone: true });
    expect(rows).toHaveLength(5);
    expect(counts.all).toBe(5);
  });

  it("an explicit closed status pill shows those rows even without showDone", () => {
    const { rows } = applyListFilters(issues, { ...DEFAULT_LIST_PARAMS, status: "done" });
    expect(ids(rows)).toEqual(["c"]);
  });

  it("views narrow before counting", () => {
    const ready = applyListFilters(issues, { ...DEFAULT_LIST_PARAMS, view: "ready" });
    expect(ids(ready.rows)).toEqual(["a"]);
    expect(ready.counts.in_progress).toBe(0);
    const blocked = applyListFilters(issues, { ...DEFAULT_LIST_PARAMS, view: "blocked" });
    expect(ids(blocked.rows)).toEqual(["b"]);
  });

  it("filters by room, assignee, type and search", () => {
    expect(ids(applyListFilters(issues, { ...DEFAULT_LIST_PARAMS, roomId: "r1" }).rows)).toEqual([
      "a",
    ]);
    expect(
      ids(applyListFilters(issues, { ...DEFAULT_LIST_PARAMS, assigneeId: "u1" }).rows),
    ).toEqual(["b"]);
    expect(
      ids(applyListFilters(issues, { ...DEFAULT_LIST_PARAMS, type: "epic", showDone: true }).rows),
    ).toEqual(["c"]);
    expect(
      ids(applyListFilters(issues, { ...DEFAULT_LIST_PARAMS, q: "paint", showDone: true }).rows),
    ).toEqual(["a", "e"]);
  });
});

describe("sortIssues", () => {
  const list = [
    makeIssue({ id: "x", rank: "a2", priority: "low", dueDate: null, updatedAt: "2026-11-03" }),
    makeIssue({
      id: "y",
      rank: "a0",
      priority: "urgent",
      dueDate: "2026-12-05",
      updatedAt: "2026-11-01",
    }),
    makeIssue({
      id: "z",
      rank: "a1",
      priority: "urgent",
      dueDate: "2026-12-01",
      updatedAt: "2026-11-02",
    }),
    makeIssue({ id: "w", rank: "Zz", priority: "high", dueDate: null, updatedAt: "2026-11-01" }),
  ];

  it("rank uses code-unit order (uppercase before lowercase)", () => {
    expect(ids(sortIssues(list, "rank"))).toEqual(["w", "y", "z", "x"]);
  });
  it("priority, ties broken by rank", () => {
    expect(ids(sortIssues(list, "priority"))).toEqual(["y", "z", "w", "x"]);
  });
  it("due date soonest first, undated last", () => {
    expect(ids(sortIssues(list, "due"))).toEqual(["z", "y", "w", "x"]);
  });
  it("updated newest first", () => {
    expect(ids(sortIssues(list, "updated"))).toEqual(["x", "z", "w", "y"]);
  });
  it("does not mutate its input", () => {
    const before = ids(list);
    sortIssues(list, "priority");
    expect(ids(list)).toEqual(before);
  });
});
