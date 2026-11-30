import { describe, expect, it } from "vitest";
import { computeProgress, ownProgress, syncStatusAndProgress } from "./progress";

const issue = (id: string, parentId: string | null, status: string, progress: number | null) =>
  ({ id, parentId, status, progress }) as never;

describe("ownProgress", () => {
  it("uses the slider, treats unset as 0 and done as 100", () => {
    expect(ownProgress({ status: "todo", progress: null })).toBe(0);
    expect(ownProgress({ status: "in_progress", progress: 42 })).toBe(42);
    expect(ownProgress({ status: "done", progress: 10 })).toBe(100);
  });
});

describe("computeProgress", () => {
  it("averages children recursively and ignores won't-do", () => {
    const p = computeProgress([
      issue("epic", null, "in_progress", null),
      issue("a", "epic", "in_progress", 50),
      issue("b", "epic", "done", null),
      issue("c", "epic", "wont_do", 0),
      issue("t", "epic", "todo", null),
      issue("s1", "t", "done", null),
      issue("s2", "t", "todo", 0),
    ]);
    expect(p.get("t")).toEqual({ pct: 50, fromChildren: true });
    // (50 + 100 + 50) / 3
    expect(p.get("epic")).toEqual({ pct: 67, fromChildren: true });
    expect(p.get("a")).toEqual({ pct: 50, fromChildren: false });
  });

  it("done parents are 100 and childless parents use their own value", () => {
    const p = computeProgress([
      issue("e", null, "done", null),
      issue("x", "e", "todo", 0),
      issue("solo", null, "todo", 30),
    ]);
    expect(p.get("e")?.pct).toBe(100);
    expect(p.get("solo")).toEqual({ pct: 30, fromChildren: false });
  });
});

describe("syncStatusAndProgress", () => {
  const todo = { status: "todo", progress: null } as const;
  const done = { status: "done", progress: 100 } as const;
  it("keeps status and slider in step", () => {
    expect(syncStatusAndProgress(todo, { progress: 30 })).toEqual({
      status: "in_progress",
      progress: 30,
    });
    expect(syncStatusAndProgress(todo, { progress: 0 })).toEqual({ status: "todo", progress: 0 });
    expect(syncStatusAndProgress(todo, { status: "done" })).toEqual({
      status: "done",
      progress: 100,
    });
    expect(syncStatusAndProgress(done, { progress: 60 })).toEqual({
      status: "in_progress",
      progress: 60,
    });
    expect(syncStatusAndProgress(done, { status: "todo" })).toEqual({
      status: "todo",
      progress: 0,
    });
    expect(syncStatusAndProgress(done, { status: "in_progress" })).toEqual({
      status: "in_progress",
      progress: 90,
    });
  });
  it("lets an explicit pair win", () => {
    expect(syncStatusAndProgress(todo, { status: "todo", progress: 50 })).toEqual({
      status: "todo",
      progress: 50,
    });
  });
});
