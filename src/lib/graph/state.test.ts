import { describe, expect, it } from "vitest";
import { blocks, issue } from "./fixtures";
import { blockedIds, durationDays, isReady, nodeState } from "./state";

describe("blockedIds", () => {
  it("marks targets of open blockers only", () => {
    const issues = [issue("a"), issue("b"), issue("c", { status: "done" }), issue("d")];
    const links = [blocks("a", "b"), blocks("c", "d")];
    expect([...blockedIds(issues, links)]).toEqual(["b"]);
  });

  it("treats won't-do blockers as finished", () => {
    const issues = [issue("a", { status: "wont_do" }), issue("b")];
    expect(blockedIds(issues, [blocks("a", "b")]).size).toBe(0);
  });

  it("ignores relates links and links to unknown issues", () => {
    const issues = [issue("a"), issue("b")];
    const links = [blocks("a", "b", "relates"), blocks("zz", "b"), blocks("a", "zz")];
    expect(blockedIds(issues, links).size).toBe(0);
  });
});

describe("nodeState / isReady", () => {
  it("done wins over everything", () => {
    expect(nodeState(issue("a", { status: "done", onHold: true }), true)).toBe("done");
    expect(nodeState(issue("a", { status: "wont_do" }), false)).toBe("done");
  });

  it("blocked beats on hold and in progress", () => {
    expect(nodeState(issue("a", { status: "in_progress", onHold: true }), true)).toBe("blocked");
  });

  it("on hold beats in progress", () => {
    expect(nodeState(issue("a", { status: "in_progress", onHold: true }), false)).toBe("on_hold");
  });

  it("in progress and ready", () => {
    expect(nodeState(issue("a", { status: "in_progress" }), false)).toBe("in_progress");
    expect(nodeState(issue("a", { status: "backlog" }), false)).toBe("ready");
  });

  it("ready = backlog/todo, not blocked, not on hold", () => {
    expect(isReady(issue("a", { status: "todo" }), false)).toBe(true);
    expect(isReady(issue("a", { status: "backlog" }), false)).toBe(true);
    expect(isReady(issue("a", { status: "todo" }), true)).toBe(false);
    expect(isReady(issue("a", { status: "todo", onHold: true }), false)).toBe(false);
    expect(isReady(issue("a", { status: "in_progress" }), false)).toBe(false);
    expect(isReady(issue("a", { status: "done" }), false)).toBe(false);
  });
});

describe("durationDays", () => {
  it("uses positive estimates and defaults the rest to 1", () => {
    expect(durationDays({ estDurationDays: 3 })).toBe(3);
    expect(durationDays({ estDurationDays: 0.5 })).toBe(0.5);
    expect(durationDays({ estDurationDays: null })).toBe(1);
    expect(durationDays({ estDurationDays: 0 })).toBe(1);
    expect(durationDays({ estDurationDays: -2 })).toBe(1);
    expect(durationDays({ estDurationDays: Number.NaN })).toBe(1);
  });
});
