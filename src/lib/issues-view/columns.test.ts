import { describe, expect, it } from "vitest";
import {
  COLUMNS,
  DEFAULT_COLUMNS,
  isDefaultColumns,
  moveColumn,
  moveColumnTo,
  normalizeColumns,
  parseColumnsSetting,
  toggleColumn,
  visibleColumns,
} from "./columns";

describe("DEFAULT_COLUMNS", () => {
  it("lists every column once, hides key by default", () => {
    expect(new Set(DEFAULT_COLUMNS.map((c) => c.id)).size).toBe(COLUMNS.length);
    expect(DEFAULT_COLUMNS.find((c) => c.id === "key")?.visible).toBe(false);
    expect(visibleColumns(DEFAULT_COLUMNS).map((c) => c.id)).toEqual([
      "title",
      "status",
      "priority",
      "room",
      "assignee",
      "due",
      "est",
      "actual",
    ]);
  });
});

describe("normalizeColumns", () => {
  it("falls back to defaults for junk", () => {
    expect(normalizeColumns(null)).toEqual(DEFAULT_COLUMNS);
    expect(normalizeColumns({ nope: 1 })).toEqual(DEFAULT_COLUMNS);
    expect(parseColumnsSetting("{not json")).toEqual(DEFAULT_COLUMNS);
    expect(parseColumnsSetting(null)).toEqual(DEFAULT_COLUMNS);
  });

  it("keeps saved order, drops unknown/duplicate ids, appends missing columns", () => {
    const out = normalizeColumns([
      { id: "due", visible: true },
      { id: "bogus", visible: true },
      { id: "title", visible: false }, // required → forced visible
      { id: "due", visible: false }, // duplicate → ignored
      { id: "room", visible: false },
    ]);
    expect(out.slice(0, 3)).toEqual([
      { id: "due", visible: true },
      { id: "title", visible: true },
      { id: "room", visible: false },
    ]);
    expect(out).toHaveLength(COLUMNS.length);
    // Missing columns come back with their default visibility.
    expect(out.find((c) => c.id === "status")?.visible).toBe(true);
    expect(out.find((c) => c.id === "key")?.visible).toBe(false);
  });
});

describe("editing", () => {
  it("toggles visibility but never hides title", () => {
    const hidden = toggleColumn(DEFAULT_COLUMNS, "room");
    expect(hidden.find((c) => c.id === "room")?.visible).toBe(false);
    expect(toggleColumn(DEFAULT_COLUMNS, "title")).toBe(DEFAULT_COLUMNS);
  });

  it("moves one step and stops at the ends", () => {
    const moved = moveColumn(DEFAULT_COLUMNS, "status", -1);
    expect(moved.slice(0, 2).map((c) => c.id)).toEqual(["status", "title"]);
    expect(moveColumn(DEFAULT_COLUMNS, "title", -1)).toBe(DEFAULT_COLUMNS);
    const last = DEFAULT_COLUMNS[DEFAULT_COLUMNS.length - 1].id;
    expect(moveColumn(DEFAULT_COLUMNS, last, 1)).toBe(DEFAULT_COLUMNS);
  });

  it("moves to a target position", () => {
    const out = moveColumnTo(DEFAULT_COLUMNS, "actual", "title");
    expect(out[0].id).toBe("actual");
    expect(out[1].id).toBe("title");
    expect(isDefaultColumns(out)).toBe(false);
    expect(isDefaultColumns(DEFAULT_COLUMNS)).toBe(true);
  });
});
