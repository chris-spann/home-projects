import { describe, expect, it } from "vitest";
import { makeIssue } from "./fixtures";
import {
  allowedParentType,
  childTypeFor,
  formValuesToInput,
  initialFormValues,
  parentCandidates,
} from "./form";

describe("hierarchy rules", () => {
  it("task under epic, subtask under task, epic top level", () => {
    expect(allowedParentType("task")).toBe("epic");
    expect(allowedParentType("subtask")).toBe("task");
    expect(allowedParentType("epic")).toBeNull();
    expect(childTypeFor("epic")).toBe("task");
    expect(childTypeFor("task")).toBe("subtask");
    expect(childTypeFor("subtask")).toBeNull();
  });

  it("parentCandidates filters by type and excludes self", () => {
    const list = [
      makeIssue({ id: "e1", type: "epic" }),
      makeIssue({ id: "t1", type: "task" }),
      makeIssue({ id: "t2", type: "task" }),
    ];
    expect(parentCandidates(list, "task").map((i) => i.id)).toEqual(["e1"]);
    expect(parentCandidates(list, "subtask", "t1").map((i) => i.id)).toEqual(["t2"]);
    expect(parentCandidates(list, "epic")).toEqual([]);
  });
});

describe("initialFormValues", () => {
  it("uses defaults for a new issue", () => {
    const v = initialFormValues(null, { type: "subtask", parentId: "t1" });
    expect(v).toMatchObject({
      type: "subtask",
      parentId: "t1",
      status: "todo",
      priority: "medium",
    });
    expect(v.repeats).toBe(false);
  });

  it("loads an existing issue, converting cents to dollar text", () => {
    const v = initialFormValues(
      makeIssue({
        estCostCents: 125050,
        recurrenceDays: 90,
        recurrenceAnchor: "due",
        estDurationDays: 3,
      }),
    );
    expect(v).toMatchObject({
      estCost: "1250.50",
      actualCost: "",
      repeats: true,
      recurrenceDays: "90",
      recurrenceAnchor: "due",
      estDurationDays: "3",
    });
  });
});

describe("formValuesToInput", () => {
  const base = initialFormValues(null);

  it("requires a title", () => {
    expect(formValuesToInput({ ...base, title: "  " })).toEqual({
      ok: false,
      error: "Title is required",
    });
  });

  it("converts values and nulls empties", () => {
    const r = formValuesToInput({
      ...base,
      title: " Fix gutter ",
      estCost: "$1,200",
      actualCost: "",
      roomId: "r1",
      dueDate: "2026-12-10",
      estDurationDays: "2",
    });
    expect(r).toEqual({
      ok: true,
      input: expect.objectContaining({
        type: "task",
        title: "Fix gutter",
        description: null,
        parentId: null,
        estCostCents: 120000,
        actualCostCents: null,
        roomId: "r1",
        vendorId: null,
        dueDate: "2026-12-10",
        startDate: null,
        estDurationDays: 2,
        onHold: false,
        onHoldReason: null,
        recurrenceDays: null,
        recurrenceAnchor: null,
      }),
    });
  });

  it("drops the parent for epics and requires one for subtasks", () => {
    const epic = formValuesToInput({ ...base, title: "x", type: "epic", parentId: "p" });
    expect(epic.ok && epic.input.parentId).toBeNull();
    expect(formValuesToInput({ ...base, title: "x", type: "subtask" }).ok).toBe(false);
  });

  it("validates money, dates, duration and recurrence", () => {
    expect(formValuesToInput({ ...base, title: "x", estCost: "lots" })).toMatchObject({
      ok: false,
    });
    expect(
      formValuesToInput({ ...base, title: "x", startDate: "2026-12-10", dueDate: "2026-12-01" }),
    ).toEqual({ ok: false, error: "Start date is after the due date" });
    expect(formValuesToInput({ ...base, title: "x", estDurationDays: "1.5" }).ok).toBe(false);
    expect(formValuesToInput({ ...base, title: "x", repeats: true, recurrenceDays: "" }).ok).toBe(
      false,
    );
    expect(formValuesToInput({ ...base, title: "x", repeats: true, recurrenceDays: "0" }).ok).toBe(
      false,
    );
  });

  it("keeps recurrence and hold reason only when enabled", () => {
    const r = formValuesToInput({
      ...base,
      title: "Replace HVAC filter",
      repeats: true,
      recurrenceDays: "90",
      recurrenceAnchor: "completion",
      onHold: false,
      onHoldReason: "stale reason",
    });
    expect(r.ok && r.input).toMatchObject({
      recurrenceDays: 90,
      recurrenceAnchor: "completion",
      onHoldReason: null,
    });
    const held = formValuesToInput({
      ...base,
      title: "x",
      onHold: true,
      onHoldReason: " waiting ",
    });
    expect(held.ok && held.input.onHoldReason).toBe("waiting");
  });
});
