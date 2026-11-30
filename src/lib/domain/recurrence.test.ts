import { describe, expect, it } from "vitest";
import type { Issue } from "@/lib/types";
import { addDays, buildNextInstance, localDateString, nextDueDate } from "./recurrence";

const base: Issue = {
  id: "orig",
  key: 7,
  type: "task",
  parentId: "parent",
  title: "Replace HVAC filter",
  description: "16x25x1 MERV 8",
  status: "done",
  priority: "medium",
  rank: "a0",
  roomId: "room",
  vendorId: "vendor",
  assigneeId: "user",
  startDate: "2026-01-01",
  dueDate: "2026-03-01",
  estCostCents: 2500,
  actualCostCents: 2300,
  estDurationDays: 1,
  progress: null,
  onHold: false,
  onHoldReason: null,
  recurrenceDays: 90,
  recurrenceAnchor: "completion",
  recurrenceSeriesId: null,
  createdBy: "user",
  completedAt: "2026-03-05T12:00:00.000Z",
  createdAt: "2026-01-01T00:00:00.000Z",
  updatedAt: "2026-03-05T12:00:00.000Z",
};

describe("addDays", () => {
  it("adds calendar days across month/year/leap boundaries", () => {
    expect(addDays("2026-01-31", 1)).toBe("2026-02-01");
    expect(addDays("2026-12-31", 1)).toBe("2027-01-01");
    expect(addDays("2028-02-28", 1)).toBe("2028-02-29");
    expect(addDays("2026-03-07", 90)).toBe("2026-06-05");
    expect(addDays("2026-03-07", -7)).toBe("2026-02-28");
  });
  it("rejects malformed dates", () => {
    expect(() => addDays("03/07/2026", 1)).toThrow();
  });
});

describe("localDateString", () => {
  it("formats the local calendar date", () => {
    expect(localDateString(new Date(2026, 0, 5, 23, 59))).toBe("2026-01-05");
  });
});

describe("nextDueDate", () => {
  it("anchors on completion by default", () => {
    expect(nextDueDate(base, "2026-03-05")).toBe("2026-06-03");
  });
  it("anchors on the due date when anchor is 'due' and a due date exists", () => {
    expect(nextDueDate({ ...base, recurrenceAnchor: "due" }, "2026-03-05")).toBe("2026-05-30");
  });
  it("falls back to completion when anchor is 'due' but there is no due date", () => {
    expect(nextDueDate({ ...base, recurrenceAnchor: "due", dueDate: null }, "2026-03-05")).toBe(
      "2026-06-03",
    );
  });
  it("treats a null anchor as completion", () => {
    expect(nextDueDate({ ...base, recurrenceAnchor: null }, "2026-03-05")).toBe("2026-06-03");
  });
  it("returns null for non-recurring issues", () => {
    expect(nextDueDate({ ...base, recurrenceDays: null }, "2026-03-05")).toBeNull();
    expect(nextDueDate({ ...base, recurrenceDays: 0 }, "2026-03-05")).toBeNull();
  });
});

describe("buildNextInstance", () => {
  it("copies the template fields and starts a new todo in the series", () => {
    const next = buildNextInstance(base, "2026-03-05")!;
    expect(next).toEqual({
      type: "task",
      title: "Replace HVAC filter",
      description: "16x25x1 MERV 8",
      parentId: "parent",
      roomId: "room",
      vendorId: "vendor",
      assigneeId: "user",
      priority: "medium",
      estCostCents: 2500,
      estDurationDays: 1,
      recurrenceDays: 90,
      recurrenceAnchor: "completion",
      status: "todo",
      dueDate: "2026-06-03",
      recurrenceSeriesId: "orig", // first repetition: series = original id
    });
    // per-instance data is not carried over
    expect(next).not.toHaveProperty("actualCostCents");
    expect(next).not.toHaveProperty("startDate");
  });

  it("keeps an existing series id", () => {
    expect(
      buildNextInstance({ ...base, recurrenceSeriesId: "series" }, "2026-03-05")!
        .recurrenceSeriesId,
    ).toBe("series");
  });

  it("returns null when the issue doesn't recur", () => {
    expect(buildNextInstance({ ...base, recurrenceDays: null }, "2026-03-05")).toBeNull();
  });
});
