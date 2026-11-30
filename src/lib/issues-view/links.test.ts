import { describe, expect, it } from "vitest";
import type { IssueLink } from "@/lib/types";
import { makeIssue } from "./fixtures";
import { findLink, linkArgs, searchIssues } from "./links";

describe("linkArgs", () => {
  it("maps directions to source/target", () => {
    expect(linkArgs("me", "other", "blocked_by")).toEqual(["other", "me", "blocks"]);
    expect(linkArgs("me", "other", "blocks")).toEqual(["me", "other", "blocks"]);
    expect(linkArgs("me", "other", "relates")).toEqual(["me", "other", "relates"]);
  });
});

describe("findLink", () => {
  const links: IssueLink[] = [
    { id: "l1", sourceId: "x", targetId: "me", type: "blocks" },
    { id: "l2", sourceId: "me", targetId: "y", type: "blocks" },
    { id: "l3", sourceId: "z", targetId: "me", type: "relates" },
  ];

  it("finds blocking links by direction", () => {
    expect(findLink(links, "me", "x", "blocked_by")?.id).toBe("l1");
    expect(findLink(links, "me", "y", "blocks")?.id).toBe("l2");
    expect(findLink(links, "me", "x", "blocks")).toBeUndefined();
  });

  it("finds related links either way round", () => {
    expect(findLink(links, "me", "z", "relates")?.id).toBe("l3");
  });
});

describe("searchIssues", () => {
  const list = [
    makeIssue({ id: "a", key: 1, title: "Paint deck", status: "done" }),
    makeIssue({ id: "b", key: 2, title: "Paint fence" }),
    makeIssue({ id: "c", key: 3, title: "Clean gutters" }),
  ];

  it("filters, excludes and puts closed issues last", () => {
    expect(searchIssues(list, "paint", []).map((i) => i.id)).toEqual(["b", "a"]);
    expect(searchIssues(list, "paint", ["b"]).map((i) => i.id)).toEqual(["a"]);
    expect(searchIssues(list, "", [], 2)).toHaveLength(2);
  });
});
