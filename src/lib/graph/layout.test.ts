import { describe, expect, it } from "vitest";
import { layoutGraph, NODE_HEIGHT, NODE_WIDTH } from "./layout";

describe("layoutGraph", () => {
  it("returns a position for every node", () => {
    const pos = layoutGraph(
      [{ id: "a" }, { id: "b" }, { id: "c" }],
      [{ source: "a", target: "b" }],
    );
    expect(Object.keys(pos).sort()).toEqual(["a", "b", "c"]);
    for (const p of Object.values(pos)) {
      expect(Number.isFinite(p.x)).toBe(true);
      expect(Number.isFinite(p.y)).toBe(true);
    }
  });

  it("LR: blockers sit to the left of what they block, without overlap", () => {
    const pos = layoutGraph(
      [{ id: "a" }, { id: "b" }, { id: "c" }],
      [
        { source: "a", target: "b" },
        { source: "b", target: "c" },
      ],
    );
    expect(pos.a.x + NODE_WIDTH).toBeLessThanOrEqual(pos.b.x);
    expect(pos.b.x + NODE_WIDTH).toBeLessThanOrEqual(pos.c.x);
  });

  it("siblings in the same rank don't overlap vertically", () => {
    const pos = layoutGraph(
      [{ id: "a" }, { id: "b" }, { id: "c" }],
      [
        { source: "a", target: "b" },
        { source: "a", target: "c" },
      ],
    );
    expect(pos.b.x).toBe(pos.c.x);
    expect(Math.abs(pos.b.y - pos.c.y)).toBeGreaterThanOrEqual(NODE_HEIGHT);
  });

  it("TB puts ranks top to bottom", () => {
    const pos = layoutGraph([{ id: "a" }, { id: "b" }], [{ source: "a", target: "b" }], {
      rankdir: "TB",
    });
    expect(pos.a.y + NODE_HEIGHT).toBeLessThanOrEqual(pos.b.y);
  });

  it("ignores edges to unknown nodes, self-loops and duplicate nodes", () => {
    const pos = layoutGraph(
      [{ id: "a" }, { id: "a" }],
      [
        { source: "a", target: "ghost" },
        { source: "a", target: "a" },
      ],
    );
    expect(Object.keys(pos)).toEqual(["a"]);
  });

  it("returns top-left corners (dagre gives centres)", () => {
    const pos = layoutGraph([{ id: "a" }], [], { nodeWidth: 100, nodeHeight: 40 });
    // Single node with 16px margins: centre is at (16 + 50, 16 + 20).
    expect(pos.a).toEqual({ x: 16, y: 16 });
  });

  it("copes with cycles", () => {
    const pos = layoutGraph(
      [{ id: "a" }, { id: "b" }],
      [
        { source: "a", target: "b" },
        { source: "b", target: "a" },
      ],
    );
    expect(Object.keys(pos)).toHaveLength(2);
  });
});
