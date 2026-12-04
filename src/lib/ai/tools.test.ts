import { describe, expect, it } from "vitest";
import { makeIssue } from "@/lib/issues-view/fixtures";
import type { Vendor } from "@/lib/types";
import { chatTools, describeChange, parseSuggestion, parseViewPhotos } from "./tools";

const issue = makeIssue({
  id: "t",
  type: "task",
  description: "STEPS\n1. Mark the route\n2. Call 811\n3. Dig",
});
const vendors: Vendor[] = [
  {
    id: "v1",
    name: "Pat's Plumbing",
    trade: "Plumber",
    phone: null,
    email: null,
    website: null,
    notes: null,
    preferredContact: null,
  },
];
const ctx = { issue, vendors };

describe("chat tools", () => {
  it("offers add_subtasks only where children are allowed", () => {
    const names = (type: "epic" | "task" | "subtask") => chatTools(type).map((t) => t.name);
    expect(names("task")).toContain("add_subtasks");
    expect(names("epic")).toContain("add_subtasks");
    expect(names("subtask")).not.toContain("add_subtasks");
    expect(names("subtask")).toEqual(
      expect.arrayContaining([
        "view_photos",
        "update_item",
        "add_note",
        "check_steps",
        "add_quote",
      ]),
    );
  });

  it("turns update_item into a patch in the app's units", () => {
    const r = parseSuggestion(
      "update_item",
      { progress: 40, due_date: "2027-01-15", est_cost_dollars: 120.5, why: "Half done" },
      ctx,
    );
    expect(r).toEqual({
      ok: true,
      value: {
        change: {
          kind: "update_item",
          patch: { progress: 40, dueDate: "2027-01-15", estCostCents: 12050 },
        },
        why: "Half done",
      },
    });
    expect(parseSuggestion("update_item", {}, ctx).ok).toBe(false);
    expect(parseSuggestion("update_item", { due_date: "Jan 15" }, ctx).ok).toBe(false);
    const parent = { ...issue, progressFromChildren: true };
    expect(parseSuggestion("update_item", { progress: 50 }, { issue: parent, vendors })).toEqual({
      ok: false,
      error: expect.stringContaining("sub-items"),
    });
  });

  it("checks steps exist and contractors are known", () => {
    expect(parseSuggestion("check_steps", { steps: [2, 1, 2], done: true }, ctx)).toEqual({
      ok: true,
      value: { change: { kind: "check_steps", steps: [1, 2], done: true }, why: null },
    });
    expect(parseSuggestion("check_steps", { steps: [4], done: true }, ctx)).toEqual({
      ok: false,
      error: "There are only 3 steps; no step 4.",
    });
    expect(parseSuggestion("add_quote", { vendor_id: "nope", amount_dollars: 10 }, ctx).ok).toBe(
      false,
    );
    const quote = parseSuggestion(
      "add_quote",
      { vendor_id: "v1", amount_dollars: 420, notes: "Haul-away included" },
      ctx,
    );
    expect(quote.ok && quote.value.change).toEqual({
      kind: "add_quote",
      vendorId: "v1",
      vendorName: "Pat's Plumbing",
      amountCents: 42000,
      notes: "Haul-away included",
    });
  });

  it("refuses subtasks under a subtask", () => {
    const sub = { ...issue, type: "subtask" as const };
    expect(
      parseSuggestion("add_subtasks", { items: [{ title: "x" }] }, { issue: sub, vendors }).ok,
    ).toBe(false);
    const ok = parseSuggestion("add_subtasks", { items: [{ title: " Dig " }] }, ctx);
    expect(ok.ok && ok.value.change).toEqual({
      kind: "add_subtasks",
      items: [{ title: "Dig", description: null }],
    });
  });

  it("validates view_photos", () => {
    expect(parseViewPhotos({ attachment_ids: ["a", "b"] })).toEqual({
      ok: true,
      value: ["a", "b"],
    });
    expect(parseViewPhotos({ attachment_ids: [] }).ok).toBe(false);
    expect(parseViewPhotos({ attachment_ids: ["1", "2", "3", "4", "5"] }).ok).toBe(false);
  });

  it("describes changes for the card", () => {
    expect(
      describeChange(
        { kind: "update_item", patch: { progress: 40, status: "in_progress" } },
        "subtask",
      ),
    ).toEqual({ title: "Update this item", lines: ["Status → In Progress", "Progress → 40%"] });
    expect(
      describeChange(
        { kind: "add_subtasks", items: [{ title: "Dig", description: null }] },
        "subtask",
      ),
    ).toEqual({ title: "Add 1 subtask", lines: ["Dig"] });
    expect(describeChange({ kind: "check_steps", steps: [1, 2], done: true }, "task").title).toBe(
      "Tick steps 1, 2",
    );
  });
});
