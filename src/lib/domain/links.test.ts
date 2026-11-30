import { describe, expect, it } from "vitest";
import type { LinkType } from "@/lib/types";
import { checkNewLink, findBlocksCycles, findBlocksPath } from "./links";

const l = (sourceId: string, targetId: string, type: LinkType = "blocks") => ({
  sourceId,
  targetId,
  type,
});

describe("findBlocksPath", () => {
  it("finds the shortest path along blocks edges", () => {
    const links = [l("a", "b"), l("b", "c"), l("c", "d"), l("a", "d")];
    expect(findBlocksPath(links, "a", "d")).toEqual(["a", "d"]);
    expect(findBlocksPath(links, "b", "d")).toEqual(["b", "c", "d"]);
  });
  it("returns null when unreachable or against edge direction", () => {
    expect(findBlocksPath([l("a", "b")], "b", "a")).toBeNull();
  });
  it("does not follow relates links", () => {
    expect(findBlocksPath([l("a", "b", "relates")], "a", "b")).toBeNull();
  });
  it("returns [x] for from === to", () => {
    expect(findBlocksPath([], "x", "x")).toEqual(["x"]);
  });
});

describe("checkNewLink", () => {
  it("accepts a fresh link", () => {
    expect(checkNewLink([l("a", "b")], "b", "c", "blocks")).toEqual({ ok: true });
  });

  it("rejects self-links of any type", () => {
    expect(checkNewLink([], "a", "a", "blocks")).toEqual({ ok: false, reason: "self" });
    expect(checkNewLink([], "a", "a", "relates")).toEqual({ ok: false, reason: "self" });
  });

  it("rejects duplicates", () => {
    expect(checkNewLink([l("a", "b")], "a", "b", "blocks")).toEqual({
      ok: false,
      reason: "duplicate",
    });
  });

  it("treats relates as undirected for duplicates", () => {
    expect(checkNewLink([l("a", "b", "relates")], "b", "a", "relates")).toEqual({
      ok: false,
      reason: "duplicate",
    });
  });

  it("allows a relates link alongside a blocks link between the same issues", () => {
    expect(checkNewLink([l("a", "b")], "a", "b", "relates")).toEqual({ ok: true });
  });

  it("rejects a direct 2-cycle with the closing path", () => {
    expect(checkNewLink([l("a", "b")], "b", "a", "blocks")).toEqual({
      ok: false,
      reason: "cycle",
      path: ["b", "a", "b"],
    });
  });

  it("rejects a long cycle and reports it in the new edge's direction", () => {
    // demo -> electrical -> drywall -> paint; adding paint -> demo closes the loop
    const links = [l("demo", "elec"), l("elec", "drywall"), l("drywall", "paint")];
    expect(checkNewLink(links, "paint", "demo", "blocks")).toEqual({
      ok: false,
      reason: "cycle",
      path: ["paint", "demo", "elec", "drywall", "paint"],
    });
  });

  it("never cycle-checks relates links", () => {
    const links = [l("a", "b"), l("b", "c")];
    expect(checkNewLink(links, "c", "a", "relates")).toEqual({ ok: true });
  });

  it("ignores relates links when cycle-checking blocks", () => {
    expect(checkNewLink([l("b", "a", "relates")], "a", "b", "blocks")).toEqual({ ok: true });
  });

  it("allows diamonds (not cycles)", () => {
    const links = [l("a", "b"), l("a", "c"), l("b", "d")];
    expect(checkNewLink(links, "c", "d", "blocks")).toEqual({ ok: true });
  });
});

describe("findBlocksCycles", () => {
  it("returns no cycles for a DAG", () => {
    expect(findBlocksCycles([l("a", "b"), l("b", "c"), l("a", "c")])).toEqual([]);
  });
  it("reports each existing cycle once", () => {
    const cycles = findBlocksCycles([l("a", "b"), l("b", "c"), l("c", "a"), l("x", "y")]);
    expect(cycles).toHaveLength(1);
    expect(cycles[0][0]).toBe(cycles[0][cycles[0].length - 1]);
    expect(new Set(cycles[0])).toEqual(new Set(["a", "b", "c"]));
  });
});
