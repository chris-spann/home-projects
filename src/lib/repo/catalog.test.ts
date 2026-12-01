import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import type { Db } from "@/lib/db/client";
import type { Vendor } from "@/lib/types";
import {
  addQuote,
  createIssue,
  createRoom,
  createUser,
  createVendor,
  deleteAttachment,
  addAttachment,
  deleteQuote,
  deleteRoom,
  deleteVendor,
  getIssueDetail,
  getUserByEmail,
  getVendor,
  listActivity,
  listRooms,
  listUsers,
  listVendors,
  NotFoundError,
  setDbForTests,
  updateQuote,
  updateRoom,
  updateVendor,
  ValidationError,
} from "./index";
import { resetTestDb, setupTestDb } from "./test-utils";

let db: Db;
let actor: string;

beforeAll(async () => {
  db = await setupTestDb();
});
afterAll(() => setDbForTests(null));
beforeEach(async () => {
  await resetTestDb(db);
  actor = (await createUser({ email: "dev@local", name: "Dev", passwordHash: "hash" })).id;
});

const vendorInput = (name: string, over: Partial<Vendor> = {}): Omit<Vendor, "id"> => ({
  name,
  trade: null,
  phone: null,
  email: null,
  website: null,
  notes: null,
  preferredContact: null,
  ...over,
});

describe("rooms", () => {
  it("creates, lists (by name), updates and validates", async () => {
    const k = await createRoom({ name: " Kitchen ", color: "#AABBCC" });
    await createRoom({ name: "basement" });
    expect(k).toMatchObject({ name: "Kitchen", color: "#aabbcc" });
    expect((await listRooms()).map((r) => r.name)).toEqual(["basement", "Kitchen"]);
    expect(await updateRoom(k.id, { color: null })).toEqual({
      id: k.id,
      name: "Kitchen",
      color: null,
    });
    await expect(createRoom({ name: "" })).rejects.toThrow(ValidationError);
    await expect(createRoom({ name: "x", color: "blue" })).rejects.toThrow(/hex/);
    await expect(updateRoom("junk", { name: "x" })).rejects.toThrow(NotFoundError);
  });

  it("clears roomId on issues when deleted, with activity", async () => {
    const room = await createRoom({ name: "Garage" });
    const issue = await createIssue({ type: "task", title: "Shelves", roomId: room.id }, actor);
    await deleteRoom(room.id);
    const d = (await getIssueDetail(issue.id))!;
    expect(d.issue.roomId).toBeNull();
    expect(d.activity[0]).toMatchObject({
      action: "updated",
      field: "roomId",
      oldValue: room.id,
      newValue: null,
      actorId: null,
    });
    expect(await listRooms()).toEqual([]);
    await expect(deleteRoom(room.id)).rejects.toThrow(NotFoundError);
  });
});

describe("vendors", () => {
  it("creates, lists, updates (partial) and gets with quotes and issues", async () => {
    const v = await createVendor(vendorInput("Sparky", { trade: "Electrician", phone: " " }));
    expect(v.phone).toBeNull();
    await createVendor(vendorInput("Acme Plumbing"));
    expect((await listVendors()).map((x) => x.name)).toEqual(["Acme Plumbing", "Sparky"]);
    const updated = await updateVendor(v.id, { phone: "555-0100" });
    expect(updated).toMatchObject({ name: "Sparky", trade: "Electrician", phone: "555-0100" });

    const issue = await createIssue({ type: "task", title: "Panel", vendorId: v.id }, actor);
    await addQuote({ issueId: issue.id, vendorId: v.id, amountCents: 150_000 }, actor);
    const got = (await getVendor(v.id))!;
    expect(got.vendor.name).toBe("Sparky");
    expect(got.quotes.map((q) => q.amountCents)).toEqual([150_000]);
    expect(got.issues.map((i) => i.title)).toEqual(["Panel"]);
    expect(await getVendor("junk")).toBeNull();
  });

  it("stores a preferred contact method, keeps it through other edits, and clears it", async () => {
    const v = await createVendor(vendorInput("Ace", { phone: "555", preferredContact: "text" }));
    expect(v.preferredContact).toBe("text");
    expect((await updateVendor(v.id, { trade: "Plumber" })).preferredContact).toBe("text");
    expect((await getVendor(v.id))!.vendor.preferredContact).toBe("text");
    expect((await updateVendor(v.id, { preferredContact: "email" })).preferredContact).toBe(
      "email",
    );
    expect((await updateVendor(v.id, { preferredContact: null })).preferredContact).toBeNull();
    // Callers that don't know about the field still work.
    const { preferredContact: _p, ...legacy } = vendorInput("Old");
    void _p;
    expect((await createVendor(legacy)).preferredContact).toBeNull();
  });

  it("clears vendorId and deletes quotes on delete", async () => {
    const v = await createVendor(vendorInput("Roofers"));
    const issue = await createIssue({ type: "task", title: "Roof", vendorId: v.id }, actor);
    await addQuote({ issueId: issue.id, vendorId: v.id, amountCents: 900_000 }, actor);
    await deleteVendor(v.id);
    const d = (await getIssueDetail(issue.id))!;
    expect(d.issue.vendorId).toBeNull();
    expect(d.quotes).toEqual([]);
    const actions = d.activity.map((a) => [a.action, a.field]);
    expect(actions).toContainEqual(["updated", "vendorId"]);
    expect(d.activity).toContainEqual(
      expect.objectContaining({ action: "quote_updated", field: "status", newValue: "deleted" }),
    );
  });
});

describe("quotes", () => {
  it("accepting a quote sets the vendor and fills an empty estimate", async () => {
    const a = await createVendor(vendorInput("A"));
    const b = await createVendor(vendorInput("B"));
    const issue = await createIssue({ type: "task", title: "Deck" }, actor);
    const qa = await addQuote({ issueId: issue.id, vendorId: a.id, amountCents: 500_000 }, actor);
    const qb = await addQuote(
      { issueId: issue.id, vendorId: b.id, amountCents: 450_000, notes: "  includes stain " },
      actor,
    );
    expect(qb.notes).toBe("includes stain");

    const accepted = await updateQuote(qb.id, { status: "accepted" }, actor);
    expect(accepted.status).toBe("accepted");
    let d = (await getIssueDetail(issue.id))!;
    expect(d.issue).toMatchObject({ vendorId: b.id, estCostCents: 450_000, vendorName: "B" });

    // Accepting another quote switches vendor but keeps the existing estimate.
    await updateQuote(qa.id, { status: "accepted" }, actor);
    d = (await getIssueDetail(issue.id))!;
    expect(d.issue).toMatchObject({ vendorId: a.id, estCostCents: 450_000 });
    const vendorChange = d.activity.find((x) => x.field === "vendorId");
    expect(vendorChange).toMatchObject({ oldValue: b.id, newValue: a.id });

    await updateQuote(qa.id, { amountCents: 480_000 }, actor);
    const amountChange = (await listActivity({ issueId: issue.id }))[0];
    expect(amountChange).toMatchObject({
      action: "quote_updated",
      field: "amountCents",
      oldValue: "500000",
      newValue: "480000",
    });

    await deleteQuote(qa.id, actor);
    d = (await getIssueDetail(issue.id))!;
    expect(d.quotes.map((q) => q.id)).toEqual([qb.id]);
    expect(d.activity[0]).toMatchObject({
      action: "quote_updated",
      field: "status",
      oldValue: "accepted",
      newValue: "deleted",
    });
  });

  it("adding an accepted quote applies it immediately", async () => {
    const v = await createVendor(vendorInput("V"));
    const issue = await createIssue({ type: "task", title: "Fence" }, actor);
    await addQuote(
      { issueId: issue.id, vendorId: v.id, amountCents: 1000, status: "accepted" },
      actor,
    );
    expect((await getIssueDetail(issue.id))!.issue).toMatchObject({
      vendorId: v.id,
      estCostCents: 1000,
    });
  });

  it("validates references and amounts", async () => {
    const v = await createVendor(vendorInput("V"));
    const issue = await createIssue({ type: "task", title: "Fence" }, actor);
    const ghost = "6b0a2b4e-0000-4000-8000-000000000000";
    await expect(
      addQuote({ issueId: ghost, vendorId: v.id, amountCents: 1 }, actor),
    ).rejects.toThrow(/Task not found/);
    await expect(
      addQuote({ issueId: issue.id, vendorId: ghost, amountCents: 1 }, actor),
    ).rejects.toThrow(/Vendor not found/);
    await expect(
      addQuote({ issueId: issue.id, vendorId: v.id, amountCents: 1.5 }, actor),
    ).rejects.toThrow(ValidationError);
    await expect(updateQuote(ghost, { status: "accepted" }, actor)).rejects.toThrow(NotFoundError);
  });
});

describe("attachments", () => {
  it("adds and deletes attachment rows with activity", async () => {
    const issue = await createIssue({ type: "task", title: "Tile" }, actor);
    const att = await addAttachment(
      {
        issueId: issue.id,
        s3Key: "a/b.jpg",
        filename: "b.jpg",
        contentType: "image/jpeg",
        sizeBytes: 123,
        kind: "receipt",
      },
      actor,
    );
    expect(att).toMatchObject({ uploadedBy: actor, kind: "receipt" });
    const deleted = await deleteAttachment(att.id, actor);
    expect(deleted.s3Key).toBe("a/b.jpg");
    const activity = await listActivity({ issueId: issue.id });
    expect(activity.map((a) => a.action)).toEqual([
      "attachment_removed",
      "attachment_added",
      "created",
    ]);
    await expect(deleteAttachment(att.id, actor)).rejects.toThrow(NotFoundError);
  });
});

describe("users", () => {
  it("normalizes emails and rejects duplicates", async () => {
    const found = await getUserByEmail("  DEV@local ");
    expect(found).toMatchObject({ id: actor, name: "Dev", passwordHash: "hash" });
    expect(await getUserByEmail("nobody@local")).toBeNull();
    await expect(
      createUser({ email: "Dev@Local", name: "Again", passwordHash: "x" }),
    ).rejects.toThrow(/already exists/);
    await createUser({ email: "amy@local", name: "Amy", passwordHash: "x" });
    expect((await listUsers()).map((u) => u.name)).toEqual(["Amy", "Dev"]);
    expect((await listUsers())[0]).not.toHaveProperty("passwordHash");
  });
});
