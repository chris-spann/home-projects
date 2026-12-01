import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import type { Db } from "@/lib/db/client";
import type { IssueInput } from "@/lib/types";
import {
  addAttachment,
  addLink,
  addQuote,
  createIssue,
  createRoom,
  createUser,
  createVendor,
  CycleError,
  deleteIssue,
  getAttachment,
  getGraph,
  getIssueDetail,
  getProjectSlug,
  listActivity,
  listIssues,
  moveIssue,
  NotFoundError,
  removeLink,
  resolveProjectSlug,
  setDbForTests,
  updateIssue,
  ValidationError,
} from "./index";
import { buildGraph } from "@/lib/graph";
import { resetTestDb, setupTestDb } from "./test-utils";

let db: Db;
let actor: string;

beforeAll(async () => {
  db = await setupTestDb();
});
afterAll(() => setDbForTests(null));
beforeEach(async () => {
  await resetTestDb(db);
  actor = (await createUser({ email: "Dev@Local", name: "Dev", passwordHash: "x" })).id;
});

const make = (input: Partial<IssueInput> & { title: string }) =>
  createIssue({ type: "task", ...input }, actor);

describe("createIssue", () => {
  it("assigns increasing keys and ranks, defaults, and a created activity", async () => {
    const a = await make({ title: "First" });
    const b = await make({ title: "  Second  " });
    expect(a.key).toBe(1);
    expect(b.key).toBe(2);
    expect(a.rank < b.rank).toBe(true);
    expect(b.title).toBe("Second");
    expect(a).toMatchObject({
      status: "todo",
      priority: "medium",
      onHold: false,
      createdBy: actor,
    });
    const activity = await listActivity({ issueId: a.id });
    expect(activity).toHaveLength(1);
    expect(activity[0]).toMatchObject({ action: "created", actorName: "Dev", newValue: "First" });
  });

  it("enforces the epic -> task -> subtask hierarchy", async () => {
    const epic = await make({ type: "epic", title: "Kitchen remodel" });
    const task = await make({ title: "Demo", parentId: epic.id });
    await expect(make({ type: "subtask", title: "x", parentId: task.id })).resolves.toBeTruthy();
    await expect(make({ type: "epic", title: "x", parentId: epic.id })).rejects.toThrow(
      ValidationError,
    );
    await expect(make({ type: "subtask", title: "x", parentId: epic.id })).rejects.toThrow(
      /must be a task/,
    );
    await expect(make({ title: "x", parentId: task.id })).rejects.toThrow(/must be a project/);
    await expect(make({ type: "subtask", title: "x" })).rejects.toThrow(/needs a parent/);
    await expect(
      make({ title: "x", parentId: "6b0a2b4e-0000-4000-8000-000000000000" }),
    ).rejects.toThrow(/Parent not found/);
  });

  it("validates references and fields", async () => {
    const ghost = "6b0a2b4e-0000-4000-8000-000000000000";
    await expect(make({ title: "   " })).rejects.toThrow(/Title is required/);
    await expect(make({ title: "x", roomId: ghost })).rejects.toThrow(/Room not found/);
    await expect(make({ title: "x", vendorId: ghost })).rejects.toThrow(/Vendor not found/);
    await expect(make({ title: "x", assigneeId: ghost })).rejects.toThrow(/Assignee not found/);
    await expect(make({ title: "x", dueDate: "2026-02-30" })).rejects.toThrow(/valid date/);
    await expect(make({ title: "x", estCostCents: -1 })).rejects.toThrow(/Estimated cost/);
    await expect(make({ title: "x", recurrenceDays: 0 })).rejects.toThrow(/Repeat interval/);
    await expect(
      make({ title: "x", startDate: "2026-05-02", dueDate: "2026-05-01" }),
    ).rejects.toThrow(/Start date/);
  });

  it("defaults the recurrence anchor and sets completedAt for closed issues", async () => {
    const r = await make({ title: "Filter", recurrenceDays: 90 });
    expect(r.recurrenceAnchor).toBe("completion");
    const d = await make({ title: "Done already", status: "done" });
    expect(d.completedAt).not.toBeNull();
  });
});

describe("listIssues", () => {
  it("joins names, derives blocked state, and supports filters", async () => {
    const room = await createRoom({ name: "Kitchen", color: "#2563EB" });
    const vendor = await createVendor({
      name: "Sparky Electric",
      trade: "Electrician",
      phone: null,
      email: null,
      website: null,
      notes: null,
    });
    const epic = await make({ type: "epic", title: "Kitchen remodel", roomId: room.id });
    const demo = await make({ title: "Demo", parentId: epic.id, roomId: room.id });
    const elec = await make({
      title: "Electrical rough-in",
      parentId: epic.id,
      vendorId: vendor.id,
      assigneeId: actor,
    });
    const held = await make({ title: "Permit", onHold: true, onHoldReason: "Waiting on city" });
    await addLink(demo.id, elec.id, "blocks", actor);

    const all = await listIssues();
    expect(all.map((i) => i.title)).toEqual([
      "Kitchen remodel",
      "Demo",
      "Electrical rough-in",
      "Permit",
    ]);
    const byTitle = Object.fromEntries(all.map((i) => [i.title, i]));
    expect(byTitle["Demo"]).toMatchObject({ roomName: "Kitchen", blockingIds: [elec.id] });
    expect(byTitle["Electrical rough-in"]).toMatchObject({
      blocked: true,
      openBlockerIds: [demo.id],
      vendorName: "Sparky Electric",
      assigneeName: "Dev",
    });
    expect(byTitle["Kitchen remodel"]).toMatchObject({ childCount: 2, doneChildCount: 0 });

    const titles = async (f: Parameters<typeof listIssues>[0]) =>
      (await listIssues(f)).map((i) => i.title);
    expect(await titles({ ready: true })).toEqual(["Demo"]);
    expect(await titles({ blocked: true })).toEqual(["Electrical rough-in"]);
    expect(await titles({ parentId: null })).toEqual(["Kitchen remodel", "Permit"]);
    expect(await titles({ parentId: epic.id })).toEqual(["Demo", "Electrical rough-in"]);
    expect(await titles({ roomId: room.id })).toEqual(["Kitchen remodel", "Demo"]);
    expect(await titles({ vendorId: vendor.id })).toEqual(["Electrical rough-in"]);
    expect(await titles({ assigneeId: actor })).toEqual(["Electrical rough-in"]);
    expect(await titles({ type: ["epic"] })).toEqual(["Kitchen remodel"]);
    expect(await titles({ search: "rough" })).toEqual(["Electrical rough-in"]);
    expect(await titles({ search: `HP-${held.key}` })).toEqual([]);
    expect(await titles({ search: "permit" })).toEqual(["Permit"]);

    await updateIssue(demo.id, { status: "done" }, actor);
    expect(await titles({ blocked: true })).toEqual([]);
    expect(await titles({ ready: true })).toEqual(["Electrical rough-in"]);
    expect(await titles({ status: ["done"] })).toEqual(["Demo"]);
    expect((await listIssues({ type: ["epic"] }))[0].doneChildCount).toBe(1);
  });

  it("rolls costs up to the epic", async () => {
    const epic = await make({ type: "epic", title: "Basement", estCostCents: 1000 });
    const t1 = await make({
      title: "Framing",
      parentId: epic.id,
      estCostCents: 50_000,
      actualCostCents: 55_000,
    });
    await make({ type: "subtask", title: "Lumber", parentId: t1.id, actualCostCents: 20_000 });
    const [e] = await listIssues({ type: ["epic"] });
    expect(e.rollup).toEqual({ estCents: 51_000, actualCents: 75_000, varianceCents: 5_000 });
  });
});

describe("updateIssue", () => {
  it("writes one activity row per changed field with raw values", async () => {
    const room = await createRoom({ name: "Garage" });
    const issue = await make({ title: "Shelves", estCostCents: 100 });
    await updateIssue(
      issue.id,
      { title: "Garage shelves", roomId: room.id, estCostCents: 100, assigneeId: actor },
      actor,
    );
    const activity = await listActivity({ issueId: issue.id });
    expect(activity.map((a) => [a.action, a.field, a.oldValue, a.newValue])).toEqual([
      ["updated", "assigneeId", null, actor],
      ["updated", "roomId", null, room.id],
      ["updated", "title", "Shelves", "Garage shelves"],
      ["created", null, null, "Shelves"],
    ]);
  });

  it("is a no-op (no activity) when nothing changes", async () => {
    const issue = await make({ title: "Same" });
    const after = await updateIssue(issue.id, { title: "Same" }, actor);
    expect(after.updatedAt).toBe(issue.updatedAt);
    expect(await listActivity({ issueId: issue.id })).toHaveLength(1);
  });

  it("sets and clears completedAt", async () => {
    const issue = await make({ title: "Thing" });
    const done = await updateIssue(issue.id, { status: "done" }, actor);
    expect(done.completedAt).not.toBeNull();
    const wont = await updateIssue(issue.id, { status: "wont_do" }, actor);
    expect(wont.completedAt).toBe(done.completedAt);
    const reopened = await updateIssue(issue.id, { status: "todo" }, actor);
    expect(reopened.completedAt).toBeNull();
  });

  it("clears the on-hold reason when taken off hold", async () => {
    const issue = await make({ title: "Wait", onHold: true, onHoldReason: "Permit" });
    const off = await updateIssue(issue.id, { onHold: false }, actor);
    expect(off.onHoldReason).toBeNull();
  });

  it("validates parent/type changes", async () => {
    const epic = await make({ type: "epic", title: "Epic" });
    const task = await make({ title: "Task", parentId: epic.id });
    await make({ type: "subtask", title: "Sub", parentId: task.id });
    await expect(updateIssue(task.id, { type: "epic", parentId: null }, actor)).rejects.toThrow(
      /only contain tasks/,
    );
    await expect(updateIssue(epic.id, { type: "task" }, actor)).rejects.toThrow(
      /only contain subtasks/,
    );
    await expect(updateIssue(epic.id, { parentId: task.id }, actor)).rejects.toThrow(
      ValidationError,
    );
    const moved = await updateIssue(task.id, { parentId: null }, actor);
    expect(moved.parentId).toBeNull();
  });

  it("throws NotFoundError for unknown or junk ids", async () => {
    await expect(updateIssue("nope", { title: "x" }, actor)).rejects.toThrow(NotFoundError);
    await expect(
      updateIssue("6b0a2b4e-0000-4000-8000-000000000000", { title: "x" }, actor),
    ).rejects.toThrow(NotFoundError);
  });

  it("ignores fields that aren't user-editable", async () => {
    const issue = await make({ title: "x" });
    const patch = { key: 999, rank: "zzz", recurrenceSeriesId: issue.id } as never;
    const after = await updateIssue(issue.id, patch, actor);
    expect(after).toMatchObject({ key: issue.key, rank: issue.rank, recurrenceSeriesId: null });
  });
});

describe("recurrence", () => {
  it("creates the next instance when a recurring issue is done", async () => {
    const room = await createRoom({ name: "Whole House" });
    const filter = await make({
      title: "Replace HVAC filter",
      description: "16x25x1",
      roomId: room.id,
      priority: "high",
      estCostCents: 2500,
      actualCostCents: 2300,
      estDurationDays: 1,
      recurrenceDays: 90,
      dueDate: "2026-01-01",
    });
    const done = await updateIssue(filter.id, { status: "done" }, actor);
    expect(done.recurrenceSeriesId).toBe(filter.id);

    const series = (await listIssues()).filter((i) => i.recurrenceSeriesId === filter.id);
    expect(series).toHaveLength(2);
    const next = series.find((i) => i.id !== filter.id)!;
    const completion = done.completedAt!;
    const local = new Date(completion);
    const completionDate = `${local.getFullYear()}-${String(local.getMonth() + 1).padStart(2, "0")}-${String(local.getDate()).padStart(2, "0")}`;
    const expected = new Date(`${completionDate}T00:00:00Z`);
    expected.setUTCDate(expected.getUTCDate() + 90);
    expect(next).toMatchObject({
      title: "Replace HVAC filter",
      description: "16x25x1",
      status: "todo",
      roomId: room.id,
      priority: "high",
      estCostCents: 2500,
      actualCostCents: null,
      estDurationDays: 1,
      recurrenceDays: 90,
      recurrenceAnchor: "completion",
      dueDate: expected.toISOString().slice(0, 10),
      key: filter.key + 1,
    });

    const origActivity = await listActivity({ issueId: filter.id });
    expect(origActivity[0]).toMatchObject({ action: "recurred", newValue: next.id });
    const nextActivity = await listActivity({ issueId: next.id });
    expect(nextActivity.map((a) => a.action)).toEqual(["recurred", "created"]);
    expect(nextActivity[0].oldValue).toBe(filter.id);
  });

  it("anchors on the due date when asked", async () => {
    const gutters = await make({
      title: "Clean gutters",
      recurrenceDays: 180,
      recurrenceAnchor: "due",
      dueDate: "2026-04-15",
    });
    await updateIssue(gutters.id, { status: "done" }, actor);
    const next = (await listIssues()).find((i) => i.id !== gutters.id)!;
    expect(next.dueDate).toBe("2026-10-12");
    expect(next.recurrenceSeriesId).toBe(gutters.id);
  });

  it("does not create duplicates when re-completing while the next one is open", async () => {
    const r = await make({ title: "Smoke detectors", recurrenceDays: 30 });
    await updateIssue(r.id, { status: "done" }, actor);
    await updateIssue(r.id, { status: "todo" }, actor);
    await updateIssue(r.id, { status: "done" }, actor);
    expect(await listIssues()).toHaveLength(2);
  });

  it("does not recur on wont_do or for non-recurring issues", async () => {
    const r = await make({ title: "Recurring", recurrenceDays: 30 });
    await updateIssue(r.id, { status: "wont_do" }, actor);
    const plain = await make({ title: "Plain" });
    await updateIssue(plain.id, { status: "done" }, actor);
    expect(await listIssues()).toHaveLength(2);
  });

  it("continues an existing series", async () => {
    const r = await make({ title: "Filter", recurrenceDays: 30 });
    await updateIssue(r.id, { status: "done" }, actor);
    const second = (await listIssues({ status: ["todo"] }))[0];
    await updateIssue(second.id, { status: "done" }, actor);
    const all = await listIssues();
    expect(all).toHaveLength(3);
    expect(all.every((i) => i.recurrenceSeriesId === r.id)).toBe(true);
  });
});

describe("moveIssue", () => {
  it("places a task between neighbours, at the start, or at the end", async () => {
    const a = await make({ title: "A" });
    const b = await make({ title: "B" });
    const c = await make({ title: "C" });
    const order = async () => (await listIssues()).map((i) => i.title).join("");

    await moveIssue(c.id, a.id, b.id, actor);
    expect(await order()).toBe("ACB");
    await moveIssue(b.id, null, a.id, actor);
    expect(await order()).toBe("BAC");
    await moveIssue(b.id, null, null, actor);
    expect(await order()).toBe("ACB");
    await moveIssue(a.id, b.id, null, actor);
    expect(await order()).toBe("CBA");
    // afterId given, beforeId null lands directly after `after`, not at the very end
    await moveIssue(a.id, c.id, null, actor);
    expect(await order()).toBe("CAB");

    const activity = await listActivity({ issueId: a.id });
    expect(activity[0]).toMatchObject({ action: "updated", field: "rank" });
  });

  it("validates ids", async () => {
    const a = await make({ title: "A" });
    await expect(moveIssue(a.id, a.id, null, actor)).rejects.toThrow(ValidationError);
    await expect(
      moveIssue(a.id, "6b0a2b4e-0000-4000-8000-000000000000", null, actor),
    ).rejects.toThrow(NotFoundError);
  });
});

describe("links", () => {
  it("adds and removes links with activity on both ends", async () => {
    const a = await make({ title: "Demo" });
    const b = await make({ title: "Drywall" });
    const link = await addLink(a.id, b.id, "blocks", actor);
    expect(link).toMatchObject({ sourceId: a.id, targetId: b.id, type: "blocks" });
    expect((await listActivity({ issueId: a.id }))[0]).toMatchObject({
      action: "link_added",
      field: "blocks",
      newValue: b.id,
    });
    expect((await listActivity({ issueId: b.id }))[0]).toMatchObject({
      action: "link_added",
      field: "blocks",
      newValue: a.id,
    });

    await removeLink(link.id, actor);
    expect((await getGraph()).links).toEqual([]);
    expect((await listActivity({ issueId: b.id }))[0]).toMatchObject({
      action: "link_removed",
      field: "blocks",
      oldValue: a.id,
    });
    await expect(removeLink(link.id, actor)).rejects.toThrow(NotFoundError);
  });

  it("rejects cycles with the full path", async () => {
    const [demo, elec, drywall, paint] = await Promise.all(
      ["Demo", "Electrical", "Drywall", "Paint"].map((title) => make({ title })),
    ).then((xs) => xs.sort((x, y) => x.key - y.key));
    await addLink(demo.id, elec.id, "blocks", actor);
    await addLink(elec.id, drywall.id, "blocks", actor);
    await addLink(drywall.id, paint.id, "blocks", actor);
    const err = await addLink(paint.id, demo.id, "blocks", actor).catch((e) => e);
    expect(err).toBeInstanceOf(CycleError);
    expect((err as CycleError).path).toEqual([paint.id, demo.id, elec.id, drywall.id, paint.id]);
    // relates never cycle-checks
    await expect(addLink(paint.id, demo.id, "relates", actor)).resolves.toBeTruthy();
  });

  it("rejects self-links, duplicates and missing endpoints", async () => {
    const a = await make({ title: "A" });
    const b = await make({ title: "B" });
    await expect(addLink(a.id, a.id, "blocks", actor)).rejects.toThrow(CycleError);
    await expect(addLink(a.id, a.id, "relates", actor)).rejects.toThrow(ValidationError);
    await addLink(a.id, b.id, "relates", actor);
    await expect(addLink(b.id, a.id, "relates", actor)).rejects.toThrow(/already linked/);
    await addLink(a.id, b.id, "blocks", actor);
    await expect(addLink(a.id, b.id, "blocks", actor)).rejects.toThrow(/already linked/);
    await expect(
      addLink(a.id, "6b0a2b4e-0000-4000-8000-000000000000", "blocks", actor),
    ).rejects.toThrow(NotFoundError);
    await expect(addLink(a.id, b.id, "bogus" as never, actor)).rejects.toThrow(ValidationError);
  });
});

describe("getIssueDetail", () => {
  it("returns everything about a task", async () => {
    const vendor = await createVendor({
      name: "Drywall Pros",
      trade: "Drywall",
      phone: null,
      email: null,
      website: null,
      notes: null,
    });
    const epic = await make({ type: "epic", title: "Basement" });
    const task = await make({ title: "Drywall", parentId: epic.id });
    const sub = await make({ type: "subtask", title: "Hang", parentId: task.id });
    const blocker = await make({ title: "Insulation" });
    const blocked = await make({ title: "Paint" });
    const related = await make({ title: "Lighting" });
    await addLink(blocker.id, task.id, "blocks", actor);
    await addLink(task.id, blocked.id, "blocks", actor);
    await addLink(related.id, task.id, "relates", actor);
    await addQuote({ issueId: task.id, vendorId: vendor.id, amountCents: 420_000 }, actor);
    await addAttachment(
      {
        issueId: task.id,
        s3Key: "k1",
        filename: "before.jpg",
        contentType: "image/jpeg",
        sizeBytes: 10,
        kind: "before",
      },
      actor,
    );

    const d = (await getIssueDetail(sub.id))!;
    expect(d.ancestors.map((i) => i.title)).toEqual(["Basement", "Drywall"]);
    expect(d.parent?.title).toBe("Drywall");

    const t = (await getIssueDetail(task.id))!;
    expect(t.issue.blocked).toBe(true);
    expect(t.children.map((i) => i.title)).toEqual(["Hang"]);
    expect(t.blockedBy.map((i) => i.title)).toEqual(["Insulation"]);
    expect(t.blocks.map((i) => i.title)).toEqual(["Paint"]);
    expect(t.related.map((i) => i.title)).toEqual(["Lighting"]);
    expect(t.links).toHaveLength(3);
    expect(t.quotes).toEqual([
      expect.objectContaining({
        vendorName: "Drywall Pros",
        amountCents: 420_000,
        status: "pending",
      }),
    ]);
    expect(t.attachments.map((a) => a.filename)).toEqual(["before.jpg"]);
    expect(t.activity[0]).toMatchObject({ action: "attachment_added", actorName: "Dev" });
    expect(t.activity.at(-1)).toMatchObject({ action: "created" });
    const times = t.activity.map((a) => a.at);
    expect([...times].sort().reverse()).toEqual(times);
  });

  it("returns null for missing or junk ids", async () => {
    expect(await getIssueDetail("6b0a2b4e-0000-4000-8000-000000000000")).toBeNull();
    expect(await getIssueDetail("not-a-uuid")).toBeNull();
  });
});

describe("deleteIssue", () => {
  it("deletes descendants, links, quotes and attachments and returns S3 keys", async () => {
    const vendor = await createVendor({
      name: "V",
      trade: null,
      phone: null,
      email: null,
      website: null,
      notes: null,
    });
    const epic = await make({ type: "epic", title: "Kitchen" });
    const task = await make({ title: "Cabinets", parentId: epic.id });
    const sub = await make({ type: "subtask", title: "Hinges", parentId: task.id });
    const outside = await make({ title: "Outside" });
    await addLink(sub.id, outside.id, "blocks", actor);
    await addQuote({ issueId: task.id, vendorId: vendor.id, amountCents: 100 }, actor);
    const att = await addAttachment(
      {
        issueId: sub.id,
        s3Key: "photos/hinge.jpg",
        filename: "hinge.jpg",
        contentType: "image/jpeg",
        sizeBytes: 5,
        kind: "photo",
      },
      actor,
    );

    const { deletedS3Keys } = await deleteIssue(epic.id, actor);
    expect(deletedS3Keys).toEqual(["photos/hinge.jpg"]);
    const graph = await getGraph();
    expect(graph.issues.map((i) => i.title)).toEqual(["Outside"]);
    expect(graph.issues[0].blocked).toBe(false);
    expect(graph.links).toEqual([]);
    expect(await getAttachment(att.id)).toBeNull();
    expect((await listActivity({ issueId: outside.id }))[0]).toMatchObject({
      action: "link_removed",
      field: "blocks",
      oldValue: sub.id,
    });
    expect((await listActivity({ issueId: epic.id }))[0]).toMatchObject({
      action: "deleted",
      oldValue: "Kitchen",
    });
    await expect(deleteIssue(epic.id, actor)).rejects.toThrow(NotFoundError);
  });
});

describe("listActivity", () => {
  it("returns newest first across issues and honours limit", async () => {
    const a = await make({ title: "A" });
    await make({ title: "B" });
    await updateIssue(a.id, { title: "A2" }, actor);
    const all = await listActivity();
    expect(all.map((x) => x.action)).toEqual(["updated", "created", "created"]);
    expect(await listActivity({ limit: 1 })).toHaveLength(1);
    expect(await listActivity({ issueId: "junk" })).toEqual([]);
  });
});

// Blocked is derived, never stored: a task stops being blocked as soon as every task that
// blocks it is closed (Done or Won't Do), however that blocker got closed. The "blocks" link
// itself stays as a record.
describe("closing a blocker unblocks what it blocks", () => {
  const meta = async (id: string) => (await listIssues()).find((i) => i.id === id)!;
  const graphNode = async (id: string) => {
    const g = await getGraph();
    return buildGraph(g.issues, g.links, { showCompleted: true }).nodes.find((n) => n.id === id)!;
  };

  it("Done unblocks in the list, Ready view, task page and graph; the link stays", async () => {
    const a = await make({ title: "Bury the downspout line" });
    const b = await make({ title: "Dig the swale" });
    await addLink(a.id, b.id, "blocks", actor);
    expect(await meta(b.id)).toMatchObject({ blocked: true, openBlockerIds: [a.id] });
    expect((await graphNode(b.id)).state).toBe("blocked");

    await updateIssue(a.id, { status: "done" }, actor);

    expect(await meta(b.id)).toMatchObject({ blocked: false, openBlockerIds: [] });
    expect((await listIssues({ blocked: true })).map((i) => i.id)).toEqual([]);
    expect((await listIssues({ ready: true })).map((i) => i.id)).toEqual([b.id]);
    const detail = (await getIssueDetail(b.id))!;
    expect(detail.issue.blocked).toBe(false);
    expect(detail.blockedBy.map((i) => i.id)).toEqual([a.id]); // still linked, just closed
    expect(await graphNode(b.id)).toMatchObject({ blocked: false, state: "ready", ready: true });
    const g = await getGraph();
    expect(buildGraph(g.issues, g.links, { showCompleted: true }).edges).toEqual([
      expect.objectContaining({ source: a.id, target: b.id, active: false }),
    ]);
  });

  it("Won't Do unblocks too", async () => {
    const a = await make({ title: "Hire a contractor" });
    const b = await make({ title: "Dig the swale" });
    await addLink(a.id, b.id, "blocks", actor);
    await updateIssue(a.id, { status: "wont_do" }, actor);
    expect(await meta(b.id)).toMatchObject({ blocked: false, openBlockerIds: [] });
  });

  it("stays blocked until the last open blocker closes", async () => {
    const a = await make({ title: "Soil test" });
    const c = await make({ title: "Regrade" });
    const b = await make({ title: "Seedbed" });
    await addLink(a.id, b.id, "blocks", actor);
    await addLink(c.id, b.id, "blocks", actor);

    await updateIssue(a.id, { status: "done" }, actor);
    expect(await meta(b.id)).toMatchObject({ blocked: true, openBlockerIds: [c.id] });

    await updateIssue(c.id, { status: "done" }, actor);
    expect(await meta(b.id)).toMatchObject({ blocked: false, openBlockerIds: [] });
  });

  it("reopening a closed blocker blocks again", async () => {
    const a = await make({ title: "Soil test" });
    const b = await make({ title: "Seedbed" });
    await addLink(a.id, b.id, "blocks", actor);
    await updateIssue(a.id, { status: "done" }, actor);
    await updateIssue(a.id, { status: "in_progress" }, actor);
    expect(await meta(b.id)).toMatchObject({ blocked: true, openBlockerIds: [a.id] });
  });

  it("a blocker closed by finishing all its subtasks unblocks", async () => {
    const a = await make({ title: "Clear the weeds" });
    const s1 = await make({ type: "subtask", title: "Spray", parentId: a.id });
    const s2 = await make({ type: "subtask", title: "Rake out", parentId: a.id });
    const b = await make({ title: "Seed tall fescue" });
    await addLink(a.id, b.id, "blocks", actor);

    await updateIssue(s1.id, { status: "done" }, actor);
    expect(await meta(b.id)).toMatchObject({ blocked: true });
    await updateIssue(s2.id, { status: "done" }, actor);

    expect((await meta(a.id)).status).toBe("done");
    expect(await meta(b.id)).toMatchObject({ blocked: false, openBlockerIds: [] });
  });

  it("a blocker closed because its project was closed unblocks", async () => {
    const epic = await make({ type: "epic", title: "Drainage" });
    const a = await make({ title: "Bury the downspout line", parentId: epic.id });
    const b = await make({ title: "Seed tall fescue" });
    await addLink(a.id, b.id, "blocks", actor);

    await updateIssue(epic.id, { status: "done" }, actor);

    expect((await meta(a.id)).status).toBe("done");
    expect(await meta(b.id)).toMatchObject({ blocked: false, openBlockerIds: [] });
  });

  it("completing a recurring blocker doesn't pass the block on to its next instance", async () => {
    const a = await make({ title: "Clean gutters", recurrenceDays: 365, dueDate: "2027-11-15" });
    const b = await make({ title: "Close-out review" });
    await addLink(a.id, b.id, "blocks", actor);

    await updateIssue(a.id, { status: "done" }, actor);

    const next = (await listIssues()).find((i) => i.title === "Clean gutters" && i.id !== a.id)!;
    expect(next.status).toBe("todo");
    expect(next.blockingIds).toEqual([]);
    expect(await meta(b.id)).toMatchObject({ blocked: false, openBlockerIds: [] });
  });
});

describe("project slugs", () => {
  it("gives every project a name-based slug in its meta; tasks get none", async () => {
    const p = await make({ type: "epic", title: "Project Fairway" });
    const task = await make({ title: "Seed tall fescue", parentId: p.id });
    const meta = await listIssues();
    expect(meta.find((i) => i.id === p.id)!.slug).toBe("project-fairway");
    expect(meta.find((i) => i.id === task.id)!.slug).toBeNull();
    expect(await getProjectSlug(p.id)).toBe("project-fairway");
    expect(await getProjectSlug(task.id)).toBeNull();
  });

  it("resolves a slug to its project, and unknown slugs to null", async () => {
    const p = await make({ type: "epic", title: "Project Fairway" });
    await make({ title: "Project Fairway task" }); // a task's name is never a project URL
    expect(await resolveProjectSlug("project-fairway")).toEqual({
      id: p.id,
      slug: "project-fairway",
    });
    expect(await resolveProjectSlug("project-fairway-task")).toBeNull();
    expect(await resolveProjectSlug("nope")).toBeNull();
  });

  it("tells duplicate names apart with the project key", async () => {
    const a = await make({ type: "epic", title: "Kitchen remodel" });
    const b = await make({ type: "epic", title: "Kitchen Remodel" });
    expect(await resolveProjectSlug(`kitchen-remodel-${a.key}`)).toMatchObject({ id: a.id });
    expect(await resolveProjectSlug(`kitchen-remodel-${b.key}`)).toMatchObject({ id: b.id });
    expect(await resolveProjectSlug("kitchen-remodel")).toBeNull();
  });

  it("after a rename, the old name still finds the project and reports the new slug", async () => {
    const p = await make({ type: "epic", title: "Backyard" });
    await updateIssue(p.id, { title: "Project Fairway" }, actor);
    await updateIssue(p.id, { title: "Fairway lawn" }, actor);
    for (const old of ["backyard", "project-fairway", "fairway-lawn"]) {
      expect(await resolveProjectSlug(old)).toEqual({ id: p.id, slug: "fairway-lawn" });
    }
  });

  it("a current name wins over another project's old name", async () => {
    const p = await make({ type: "epic", title: "Garage" });
    await updateIssue(p.id, { title: "Workshop" }, actor);
    const q = await make({ type: "epic", title: "Garage" });
    expect(await resolveProjectSlug("garage")).toEqual({ id: q.id, slug: "garage" });
  });
});
