import { describe, expect, it } from "vitest";
import { buildGraph, descendantIds } from "./build";
import { blocks, issue } from "./fixtures";

const ids = (g: { nodes: { id: string }[] }) => g.nodes.map((n) => n.id).sort();

describe("buildGraph", () => {
  const issues = [
    issue("e1", { type: "epic" }),
    issue("a", { parentId: "e1" }),
    issue("b", { parentId: "e1" }),
    issue("c", { status: "done" }),
    issue("d"),
    issue("lonely"),
  ];
  const links = [blocks("a", "b"), blocks("c", "d"), blocks("a", "lonely", "relates")];

  it("defaults: open, linked, non-epic nodes and their blocks edges", () => {
    const g = buildGraph(issues, links);
    expect(ids(g)).toEqual(["a", "b"]);
    expect(g.edges).toEqual([{ id: "a>b", source: "a", target: "b", active: true }]);
  });

  it("never includes epics, even when linked", () => {
    const g = buildGraph([...issues], [...links, blocks("e1", "a")], { showUnlinked: true });
    expect(ids(g)).not.toContain("e1");
    expect(g.edges.some((e) => e.source === "e1")).toBe(false);
  });

  it("showCompleted brings back closed issues and their (inactive) edges", () => {
    const g = buildGraph(issues, links, { showCompleted: true });
    expect(ids(g)).toEqual(["a", "b", "c", "d"]);
    expect(g.edges.find((e) => e.id === "c>d")?.active).toBe(false);
  });

  it("hiding completed can orphan a node, which is then hidden", () => {
    // d's only edge comes from done c.
    expect(ids(buildGraph(issues, links))).not.toContain("d");
    expect(ids(buildGraph(issues, links, { showUnlinked: true }))).toContain("d");
  });

  it("showUnlinked includes isolated issues", () => {
    const g = buildGraph(issues, links, { showUnlinked: true });
    expect(ids(g)).toEqual(["a", "b", "d", "lonely"]);
  });

  it("filters to one epic's descendants (any depth)", () => {
    const nested = [
      ...issues,
      issue("a1", { type: "subtask", parentId: "a" }),
      issue("x", { parentId: "e2" }),
      issue("e2", { type: "epic" }),
    ];
    const g = buildGraph(nested, [...links, blocks("a1", "b"), blocks("x", "a")], {
      epicId: "e1",
    });
    expect(ids(g)).toEqual(["a", "a1", "b"]);
    // Edge from outside the epic is dropped.
    expect(g.edges.map((e) => e.id).sort()).toEqual(["a1>b", "a>b"]);
  });

  it("keeps blocked state from blockers outside the visible set", () => {
    const g = buildGraph(
      [issue("e1", { type: "epic" }), issue("a", { parentId: "e1" }), issue("ext")],
      [blocks("ext", "a")],
      { epicId: "e1", showUnlinked: true },
    );
    expect(g.nodes[0]).toMatchObject({ id: "a", blocked: true, state: "blocked", ready: false });
  });

  it("derives node state and readiness", () => {
    const g = buildGraph(
      [issue("a", { status: "in_progress" }), issue("b"), issue("c", { onHold: true })],
      [blocks("a", "b"), blocks("c", "a", "relates"), blocks("c", "b")],
    );
    const byId = Object.fromEntries(g.nodes.map((n) => [n.id, n]));
    expect(byId.a).toMatchObject({ state: "in_progress", ready: false, blocked: false });
    expect(byId.b).toMatchObject({ state: "blocked", ready: false, blocked: true });
    expect(byId.c).toMatchObject({ state: "on_hold", ready: false });
  });

  it("drops self-links, duplicates and links to unknown issues", () => {
    const g = buildGraph(
      [issue("a"), issue("b")],
      [blocks("a", "a"), blocks("a", "b"), { ...blocks("a", "b"), id: "dup" }, blocks("a", "zz")],
    );
    expect(g.edges.map((e) => e.id)).toEqual(["a>b"]);
  });

  it("returns the original issue objects", () => {
    const a = issue("a");
    const g = buildGraph([a, issue("b")], [blocks("a", "b")]);
    expect(g.nodes.find((n) => n.id === "a")?.issue).toBe(a);
  });
});

describe("descendantIds", () => {
  it("walks all levels and survives parent cycles", () => {
    const issues = [
      issue("root"),
      issue("a", { parentId: "root" }),
      issue("b", { parentId: "a" }),
      issue("p", { parentId: "q" }),
      issue("q", { parentId: "p" }),
    ];
    expect([...descendantIds(issues, "root")].sort()).toEqual(["a", "b"]);
    expect([...descendantIds(issues, "p")].sort()).toEqual(["q"]);
    expect(descendantIds(issues, "missing").size).toBe(0);
  });
});
