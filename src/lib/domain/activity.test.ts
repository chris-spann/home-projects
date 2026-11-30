import { describe, expect, it } from "vitest";
import type { Issue } from "@/lib/types";
import { diffIssue, toActivityString, type TrackedField } from "./activity";

type Tracked = Pick<Issue, TrackedField>;
const before: Tracked = {
  type: "task",
  title: "Paint",
  description: null,
  status: "todo",
  priority: "medium",
  parentId: null,
  roomId: "room-1",
  vendorId: null,
  assigneeId: null,
  startDate: null,
  dueDate: null,
  estCostCents: 1000,
  actualCostCents: null,
  estDurationDays: null,
  progress: null,
  onHold: false,
  onHoldReason: null,
  recurrenceDays: null,
  recurrenceAnchor: null,
};

describe("toActivityString", () => {
  it("stringifies values", () => {
    expect(toActivityString(null)).toBeNull();
    expect(toActivityString(undefined)).toBeNull();
    expect(toActivityString(true)).toBe("true");
    expect(toActivityString(false)).toBe("false");
    expect(toActivityString(1500)).toBe("1500");
    expect(toActivityString("x")).toBe("x");
  });
});

describe("diffIssue", () => {
  it("returns nothing when unchanged", () => {
    expect(diffIssue(before, { ...before })).toEqual([]);
  });

  it("returns one change per changed field, as strings", () => {
    const changes = diffIssue(before, {
      ...before,
      status: "done",
      estCostCents: 1200,
      onHold: true,
      description: "Two coats",
    });
    expect(changes).toEqual([
      { field: "description", oldValue: null, newValue: "Two coats" },
      { field: "status", oldValue: "todo", newValue: "done" },
      { field: "estCostCents", oldValue: "1000", newValue: "1200" },
      { field: "onHold", oldValue: "false", newValue: "true" },
    ]);
  });

  it("uses the display function for values", () => {
    const changes = diffIssue(before, { ...before, roomId: "room-2" }, (field, v) =>
      field === "roomId" ? `Room ${String(v).slice(-1)}` : toActivityString(v),
    );
    expect(changes).toEqual([{ field: "roomId", oldValue: "Room 1", newValue: "Room 2" }]);
  });
});
