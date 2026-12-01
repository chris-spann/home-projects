import { describe, expect, it } from "vitest";
import {
  DEFAULT_LIST_PARAMS,
  hasActiveFilters,
  listHref,
  parseListParams,
  serializeListParams,
} from "./params";

describe("parseListParams", () => {
  it("returns defaults for empty input", () => {
    expect(parseListParams({})).toEqual(DEFAULT_LIST_PARAMS);
    expect(parseListParams(undefined)).toEqual(DEFAULT_LIST_PARAMS);
  });

  it("reads every known param", () => {
    expect(
      parseListParams({
        status: "in_progress",
        view: "ready",
        room: "r1",
        assignee: "u1",
        type: "epic",
        q: "  paint ",
        done: "1",
        sort: "due",
      }),
    ).toEqual({
      status: "in_progress",
      view: "ready",
      roomId: "r1",
      assigneeId: "u1",
      type: "epic",
      q: "paint",
      showDone: true,
      sort: "due",
    });
  });

  it("ignores unknown enum values and takes the first of repeated params", () => {
    const p = parseListParams({
      status: "bogus",
      view: "nope",
      sort: ["priority", "due"],
      type: "x",
    });
    expect(p.status).toBeNull();
    expect(p.view).toBe("all");
    expect(p.type).toBeNull();
    expect(p.sort).toBe("priority");
  });

  it("accepts URLSearchParams", () => {
    expect(parseListParams(new URLSearchParams("view=blocked&done=true")).view).toBe("blocked");
    expect(parseListParams(new URLSearchParams("done=true")).showDone).toBe(true);
  });
});

describe("serializeListParams / listHref", () => {
  it("omits defaults so the default view is a bare path", () => {
    expect(serializeListParams(DEFAULT_LIST_PARAMS).toString()).toBe("");
    expect(listHref(DEFAULT_LIST_PARAMS)).toBe("/tasks");
  });

  it("round-trips through parse", () => {
    const p = {
      ...DEFAULT_LIST_PARAMS,
      status: "done" as const,
      q: "deck",
      sort: "updated" as const,
    };
    const href = listHref(p);
    expect(parseListParams(new URLSearchParams(href.split("?")[1]))).toEqual(p);
  });

  it("applies a patch", () => {
    expect(listHref(DEFAULT_LIST_PARAMS, { view: "ready", roomId: "r9" })).toBe(
      "/tasks?view=ready&room=r9",
    );
    expect(listHref({ ...DEFAULT_LIST_PARAMS, roomId: "r9" }, { roomId: null })).toBe("/tasks");
  });
});

describe("hasActiveFilters", () => {
  it("ignores sort and show-done", () => {
    expect(hasActiveFilters({ ...DEFAULT_LIST_PARAMS, sort: "due", showDone: true })).toBe(false);
    expect(hasActiveFilters({ ...DEFAULT_LIST_PARAMS, q: "x" })).toBe(true);
  });
});
