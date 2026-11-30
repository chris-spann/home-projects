import { describe, expect, it } from "vitest";
import type { IssueStatus, LinkType } from "@/lib/types";
import { deriveBlocking, isClosed, isOpen } from "./blocking";

const issue = (id: string, status: IssueStatus = "todo") => ({ id, status });
const link = (sourceId: string, targetId: string, type: LinkType = "blocks") => ({
  sourceId,
  targetId,
  type,
});

describe("isOpen / isClosed", () => {
  it("treats done and wont_do as closed", () => {
    expect(isClosed("done")).toBe(true);
    expect(isClosed("wont_do")).toBe(true);
    for (const s of ["backlog", "todo", "in_progress"] as const) expect(isOpen(s)).toBe(true);
  });
});

describe("deriveBlocking", () => {
  it("marks an issue blocked while any blocker is open", () => {
    const state = deriveBlocking(
      [issue("a"), issue("b", "done"), issue("c")],
      [link("a", "c"), link("b", "c")],
    );
    expect(state.get("c")).toEqual({ blocked: true, openBlockerIds: ["a"], blockingIds: [] });
    expect(state.get("a")).toEqual({ blocked: false, openBlockerIds: [], blockingIds: ["c"] });
    // closed blockers still list what they block
    expect(state.get("b")!.blockingIds).toEqual(["c"]);
  });

  it("unblocks when every blocker is closed (done or wont_do)", () => {
    const state = deriveBlocking(
      [issue("a", "done"), issue("b", "wont_do"), issue("c")],
      [link("a", "c"), link("b", "c")],
    );
    expect(state.get("c")!.blocked).toBe(false);
    expect(state.get("c")!.openBlockerIds).toEqual([]);
  });

  it("ignores relates links", () => {
    const state = deriveBlocking([issue("a"), issue("b")], [link("a", "b", "relates")]);
    expect(state.get("b")!.blocked).toBe(false);
    expect(state.get("a")!.blockingIds).toEqual([]);
  });

  it("ignores links to missing issues", () => {
    const state = deriveBlocking([issue("a")], [link("ghost", "a"), link("a", "ghost")]);
    expect(state.get("a")).toEqual({ blocked: false, openBlockerIds: [], blockingIds: [] });
  });

  it("returns a default entry for every issue", () => {
    const state = deriveBlocking([issue("a"), issue("b")], []);
    expect([...state.keys()]).toEqual(["a", "b"]);
  });
});
