import { describe, expect, it } from "vitest";
import type { IssueWithMeta } from "@/lib/types";
import { isReady, matchesFilter } from "./filter";

const make = (over: Partial<IssueWithMeta>): IssueWithMeta => ({
  id: "id",
  key: 12,
  type: "task",
  parentId: null,
  title: "Paint the kitchen",
  description: "Eggshell finish",
  status: "todo",
  priority: "medium",
  rank: "a0",
  roomId: null,
  vendorId: null,
  assigneeId: null,
  startDate: null,
  dueDate: null,
  estCostCents: null,
  actualCostCents: null,
  estDurationDays: null,
  progress: null,
  onHold: false,
  onHoldReason: null,
  recurrenceDays: null,
  recurrenceAnchor: null,
  recurrenceSeriesId: null,
  createdBy: null,
  completedAt: null,
  createdAt: "",
  updatedAt: "",
  blocked: false,
  openBlockerIds: [],
  blockingIds: [],
  childCount: 0,
  doneChildCount: 0,
  rollup: { estCents: 0, actualCents: 0, varianceCents: 0 },
  progressPct: 0,
  progressFromChildren: false,
  noteCount: 0,
  roomName: null,
  vendorName: null,
  assigneeName: null,
  slug: null,
  ...over,
});

describe("isReady", () => {
  it("is true for unblocked, not-on-hold backlog/todo non-epics", () => {
    expect(isReady(make({ status: "todo" }))).toBe(true);
    expect(isReady(make({ status: "backlog", type: "subtask" }))).toBe(true);
  });
  it("is false otherwise", () => {
    expect(isReady(make({ status: "in_progress" }))).toBe(false);
    expect(isReady(make({ status: "done" }))).toBe(false);
    expect(isReady(make({ blocked: true }))).toBe(false);
    expect(isReady(make({ onHold: true }))).toBe(false);
    expect(isReady(make({ type: "epic" }))).toBe(false);
  });
});

describe("matchesFilter", () => {
  it("matches everything with no filter", () => {
    expect(matchesFilter(make({}))).toBe(true);
    expect(matchesFilter(make({}), {})).toBe(true);
  });

  it("filters by status and type lists (empty list = no constraint)", () => {
    const i = make({ status: "in_progress", type: "subtask" });
    expect(matchesFilter(i, { status: ["todo", "in_progress"] })).toBe(true);
    expect(matchesFilter(i, { status: ["todo"] })).toBe(false);
    expect(matchesFilter(i, { status: [] })).toBe(true);
    expect(matchesFilter(i, { type: ["task"] })).toBe(false);
    expect(matchesFilter(i, { type: ["subtask"] })).toBe(true);
  });

  it("filters by room, vendor and assignee", () => {
    const i = make({ roomId: "r1", vendorId: "v1", assigneeId: "u1" });
    expect(matchesFilter(i, { roomId: "r1", vendorId: "v1", assigneeId: "u1" })).toBe(true);
    expect(matchesFilter(i, { roomId: "r2" })).toBe(false);
    expect(matchesFilter(i, { vendorId: "v2" })).toBe(false);
    expect(matchesFilter(i, { assigneeId: "u2" })).toBe(false);
  });

  it("distinguishes parentId undefined / null / id", () => {
    const top = make({ parentId: null });
    const child = make({ parentId: "p" });
    expect(matchesFilter(child, {})).toBe(true);
    expect(matchesFilter(top, { parentId: null })).toBe(true);
    expect(matchesFilter(child, { parentId: null })).toBe(false);
    expect(matchesFilter(child, { parentId: "p" })).toBe(true);
    expect(matchesFilter(top, { parentId: "p" })).toBe(false);
  });

  it("filters by blocked and ready in both directions", () => {
    const blocked = make({ blocked: true });
    const ready = make({});
    expect(matchesFilter(blocked, { blocked: true })).toBe(true);
    expect(matchesFilter(ready, { blocked: true })).toBe(false);
    expect(matchesFilter(ready, { blocked: false })).toBe(true);
    expect(matchesFilter(ready, { ready: true })).toBe(true);
    expect(matchesFilter(blocked, { ready: true })).toBe(false);
    expect(matchesFilter(blocked, { ready: false })).toBe(true);
  });

  it("searches title and description case-insensitively", () => {
    const i = make({});
    expect(matchesFilter(i, { search: "KITCHEN" })).toBe(true);
    expect(matchesFilter(i, { search: "eggshell" })).toBe(true);
    // Internal keys are not user-facing, so they aren't searchable.
    expect(matchesFilter(i, { search: "hp-12" })).toBe(false);
    expect(matchesFilter(i, { search: "garage" })).toBe(false);
    expect(matchesFilter(i, { search: "   " })).toBe(true);
    expect(matchesFilter(make({ description: null }), { search: "eggshell" })).toBe(false);
  });

  it("combines filters with AND", () => {
    const i = make({ roomId: "r1", status: "todo" });
    expect(matchesFilter(i, { roomId: "r1", status: ["done"] })).toBe(false);
    expect(matchesFilter(i, { roomId: "r1", status: ["todo"], ready: true })).toBe(true);
  });
});
