import { describe, expect, it } from "vitest";
import { criticalPath } from "./critical-path";
import { blocks, issue } from "./fixtures";

describe("criticalPath", () => {
  it("is empty with no open issues", () => {
    expect(criticalPath([], [])).toEqual({ ids: [], linkIds: [], totalDays: 0, cycleIds: [] });
    expect(criticalPath([issue("a", { status: "done" })], []).ids).toEqual([]);
  });

  it("a single chain", () => {
    const issues = [
      issue("a", { estDurationDays: 2 }),
      issue("b", { estDurationDays: 3 }),
      issue("c", { estDurationDays: 1 }),
    ];
    const r = criticalPath(issues, [blocks("a", "b"), blocks("b", "c")]);
    expect(r.ids).toEqual(["a", "b", "c"]);
    expect(r.linkIds).toEqual(["a>b", "b>c"]);
    expect(r.totalDays).toBe(6);
    expect(r.cycleIds).toEqual([]);
  });

  it("picks the heavier branch, not the longer one", () => {
    // a → b → c → d (1+1+1+1 = 4) vs a → x → d (1+10+1 = 12)
    const issues = [
      issue("a"),
      issue("b"),
      issue("c"),
      issue("d"),
      issue("x", { estDurationDays: 10 }),
    ];
    const links = [
      blocks("a", "b"),
      blocks("b", "c"),
      blocks("c", "d"),
      blocks("a", "x"),
      blocks("x", "d"),
    ];
    const r = criticalPath(issues, links);
    expect(r.ids).toEqual(["a", "x", "d"]);
    expect(r.totalDays).toBe(12);
  });

  it("counts missing estimates as 1 day", () => {
    const r = criticalPath([issue("a"), issue("b")], [blocks("a", "b")]);
    expect(r.totalDays).toBe(2);
  });

  it("handles diamonds and multiple roots", () => {
    //  r1(5) ┐
    //        ├→ m(1) → end(1)
    //  r2(2) ┘
    const issues = [
      issue("r2", { estDurationDays: 2 }),
      issue("r1", { estDurationDays: 5 }),
      issue("m"),
      issue("end"),
    ];
    const r = criticalPath(issues, [blocks("r1", "m"), blocks("r2", "m"), blocks("m", "end")]);
    expect(r.ids).toEqual(["r1", "m", "end"]);
    expect(r.totalDays).toBe(7);
  });

  it("ignores closed issues and their edges", () => {
    const issues = [
      issue("a", { status: "done", estDurationDays: 50 }),
      issue("b", { estDurationDays: 2 }),
      issue("c", { estDurationDays: 2 }),
    ];
    const r = criticalPath(issues, [blocks("a", "b"), blocks("b", "c")]);
    expect(r.ids).toEqual(["b", "c"]);
    expect(r.totalDays).toBe(4);
  });

  it("ignores epics and relates links", () => {
    const issues = [issue("e", { type: "epic", estDurationDays: 99 }), issue("a"), issue("b")];
    const r = criticalPath(issues, [blocks("e", "a"), blocks("a", "b", "relates")]);
    expect(r.ids).toHaveLength(1);
    expect(r.totalDays).toBe(1);
  });

  it("with no edges, the single longest task", () => {
    const r = criticalPath([issue("a"), issue("b", { estDurationDays: 4 })], []);
    expect(r).toMatchObject({ ids: ["b"], linkIds: [], totalDays: 4 });
  });

  it("breaks ties by input order", () => {
    const r = criticalPath(
      [issue("a"), issue("b"), issue("c")],
      [blocks("a", "c"), blocks("b", "c")],
    );
    expect(r.ids).toEqual(["a", "c"]);
  });

  it("is robust to cycles: terminates, flags them, and still finds a path elsewhere", () => {
    const issues = [
      issue("p", { estDurationDays: 3 }),
      issue("q", { estDurationDays: 3 }),
      issue("after"),
      issue("a", { estDurationDays: 2 }),
      issue("b", { estDurationDays: 2 }),
    ];
    const links = [blocks("p", "q"), blocks("q", "p"), blocks("q", "after"), blocks("a", "b")];
    const r = criticalPath(issues, links);
    expect(r.cycleIds.sort()).toEqual(["after", "p", "q"]);
    expect(r.ids).toEqual(["a", "b"]);
    expect(r.totalDays).toBe(4);
  });

  it("a graph that is entirely a cycle yields an empty path", () => {
    const r = criticalPath([issue("a"), issue("b")], [blocks("a", "b"), blocks("b", "a")]);
    expect(r.ids).toEqual([]);
    expect(r.cycleIds.sort()).toEqual(["a", "b"]);
  });

  it("ignores self-links and duplicate links", () => {
    const r = criticalPath(
      [issue("a"), issue("b")],
      [blocks("a", "a"), blocks("a", "b"), { ...blocks("a", "b"), id: "dup" }],
    );
    expect(r).toMatchObject({ ids: ["a", "b"], linkIds: ["a>b"], totalDays: 2, cycleIds: [] });
  });

  it("scales to a long chain", () => {
    const n = 2000;
    const issues = Array.from({ length: n }, (_, i) => issue(`n${i}`));
    const links = issues.slice(1).map((it, i) => blocks(`n${i}`, it.id));
    const r = criticalPath(issues, links);
    expect(r.ids).toHaveLength(n);
    expect(r.totalDays).toBe(n);
  });
});
