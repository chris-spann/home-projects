import { describe, expect, it } from "vitest";
import type { ActivityEntry } from "@/lib/types";
import { formatActivity } from "./activity";

const entry = (o: Partial<ActivityEntry>): ActivityEntry => ({
  id: "act",
  issueId: "i1",
  actorId: "u1",
  actorName: "Dev",
  action: "updated",
  field: null,
  oldValue: null,
  newValue: null,
  at: "2026-11-30T12:00:00.000Z",
  ...o,
});

describe("formatActivity", () => {
  it("status change uses labels and an arrow", () => {
    expect(
      formatActivity(entry({ field: "status", oldValue: "todo", newValue: "in_progress" })),
    ).toBe("Dev changed status from To Do → In Progress");
  });

  it("created", () => {
    expect(formatActivity(entry({ action: "created" }))).toBe("Dev created this issue");
  });

  it("falls back to the lookup, then 'Someone', for the actor", () => {
    expect(formatActivity(entry({ action: "created", actorName: null }), { u1: "Sam" })).toBe(
      "Sam created this issue",
    );
    expect(formatActivity(entry({ action: "created", actorName: null, actorId: null }))).toBe(
      "Someone created this issue",
    );
  });

  it("set / cleared phrasing", () => {
    expect(formatActivity(entry({ field: "dueDate", newValue: "2026-12-24" }))).toBe(
      "Dev set due date to Dec 24, 2026",
    );
    expect(formatActivity(entry({ field: "estCostCents", oldValue: "50000" }))).toBe(
      "Dev cleared estimate (was $500)",
    );
  });

  it("resolves ids through the lookup", () => {
    expect(
      formatActivity(entry({ field: "assigneeId", oldValue: "u1", newValue: "u2" }), {
        u1: "Dev",
        u2: "Sam",
      }),
    ).toBe("Dev changed assignee from Dev → Sam");
    expect(formatActivity(entry({ field: "roomId", newValue: "r1" }), { r1: "Kitchen" })).toBe(
      "Dev set room to Kitchen",
    );
  });

  it("formats money and priorities", () => {
    expect(
      formatActivity(entry({ field: "actualCostCents", oldValue: "10000", newValue: "12550" })),
    ).toBe("Dev changed actual cost from $100 → $125.50");
    expect(formatActivity(entry({ field: "priority", oldValue: "low", newValue: "urgent" }))).toBe(
      "Dev changed priority from Low → Urgent",
    );
  });

  it("special-cases description, hold and rank", () => {
    expect(formatActivity(entry({ field: "description", newValue: "long text" }))).toBe(
      "Dev updated the description",
    );
    expect(formatActivity(entry({ field: "onHold", oldValue: "false", newValue: "true" }))).toBe(
      "Dev put this on hold",
    );
    expect(formatActivity(entry({ field: "onHold", oldValue: "true", newValue: "false" }))).toBe(
      "Dev took this off hold",
    );
    expect(formatActivity(entry({ field: "rank" }))).toBe("Dev reordered this issue");
  });

  it("links, attachments and quotes", () => {
    expect(
      formatActivity(entry({ action: "link_added", field: "blocks", newValue: "i9" }), {
        i9: "HP-9 Order tile",
      }),
    ).toBe("Dev added a blocking link with HP-9 Order tile");
    expect(formatActivity(entry({ action: "link_removed" }))).toBe("Dev removed a link");
    expect(formatActivity(entry({ action: "attachment_added", newValue: "receipt.pdf" }))).toBe(
      "Dev attached receipt.pdf",
    );
    expect(
      formatActivity(
        entry({
          action: "quote_updated",
          field: "status",
          oldValue: "pending",
          newValue: "accepted",
        }),
      ),
    ).toBe("Dev changed quote status from Pending → Accepted");
    expect(formatActivity(entry({ action: "quote_added" }))).toBe("Dev added a quote");
  });

  it("recurred", () => {
    expect(formatActivity(entry({ action: "recurred" }))).toBe(
      "Dev completed a repeat — next one created",
    );
  });
});
