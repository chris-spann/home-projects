import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import type { Db } from "@/lib/db/client";
import { createIssue, createUser, createVendor, deleteIssue, deleteVendor } from "./index";
import { setDbForTests } from "./db";
import {
  addReview,
  deleteReview,
  listReviews,
  ratingSummaries,
  summarize,
  updateReview,
} from "./reviews";
import { resetTestDb, setupTestDb } from "./test-utils";

const vendor = (name: string) => ({
  name,
  trade: null,
  phone: null,
  email: null,
  website: null,
  notes: null,
});

let db: Db;
let me: string;
let other: string;

beforeAll(async () => {
  db = await setupTestDb();
});
beforeEach(async () => {
  await resetTestDb(db);
  me = (await createUser({ email: "c@x", name: "Chris", passwordHash: "x" })).id;
  other = (await createUser({ email: "m@x", name: "Meghan", passwordHash: "x" })).id;
});
afterAll(() => setDbForTests(null));

describe("contractor reviews", () => {
  it("stores reviews of past work without needing a task", async () => {
    const v = await createVendor(vendor("Ace Electric"));
    const r = await addReview(
      v.id,
      { rating: 5, work: " Rewired the garage ", workDate: "2024-06-01", comment: "Fast, tidy" },
      me,
    );
    expect(r).toMatchObject({
      rating: 5,
      work: "Rewired the garage",
      workDate: "2024-06-01",
      issueId: null,
      authorName: "Chris",
    });
  });

  it("can link a task, and keeps the review (unlinked) if the task is deleted", async () => {
    const v = await createVendor(vendor("Ace Electric"));
    const task = await createIssue({ type: "task", title: "Panel upgrade" }, me);
    await addReview(v.id, { rating: 4, issueId: task.id }, me);
    expect((await listReviews(v.id))[0].issueTitle).toBe("Panel upgrade");
    await deleteIssue(task.id, me);
    expect((await listReviews(v.id))[0]).toMatchObject({
      rating: 4,
      issueId: null,
      issueTitle: null,
    });
  });

  it("validates rating, dates and references", async () => {
    const v = await createVendor(vendor("Ace"));
    await expect(addReview(v.id, { rating: 0 }, me)).rejects.toThrow();
    await expect(addReview(v.id, { rating: 6 }, me)).rejects.toThrow();
    await expect(addReview(v.id, { rating: 3.5 }, me)).rejects.toThrow();
    await expect(addReview(v.id, { rating: 3, workDate: "June" }, me)).rejects.toThrow();
    await expect(
      addReview(v.id, { rating: 3, issueId: "33333333-3333-4333-8333-333333333333" }, me),
    ).rejects.toThrow("Task not found");
    await expect(
      addReview("33333333-3333-4333-8333-333333333333", { rating: 3 }, me),
    ).rejects.toThrow("Contractor not found");
  });

  it("only the author can edit or delete; summaries average per contractor", async () => {
    const v = await createVendor(vendor("Ace"));
    const w = await createVendor(vendor("Bob's Roofing"));
    const mine = await addReview(v.id, { rating: 5 }, me);
    await addReview(v.id, { rating: 4 }, other);
    await addReview(w.id, { rating: 2 }, me);
    await expect(updateReview(mine.id, { rating: 1 }, other)).rejects.toThrow("your own");
    await expect(deleteReview(mine.id, other)).rejects.toThrow("your own");
    expect(
      (await updateReview(mine.id, { rating: 3, comment: "Slower this time" }, me)).rating,
    ).toBe(3);

    const s = await ratingSummaries();
    expect(s.get(v.id)).toEqual({ average: 3.5, count: 2 });
    expect(s.get(w.id)).toEqual({ average: 2, count: 1 });

    await deleteReview(mine.id, me);
    expect((await ratingSummaries()).get(v.id)).toEqual({ average: 4, count: 1 });
  });

  it("are removed with the contractor", async () => {
    const v = await createVendor(vendor("Ace"));
    await addReview(v.id, { rating: 5 }, me);
    await deleteVendor(v.id);
    expect(await listReviews(v.id)).toEqual([]);
  });

  it("summarize rounds to one decimal", () => {
    expect(summarize([1, 2, 2].map((rating) => ({ vendorId: "v", rating }))).get("v")).toEqual({
      average: 1.7,
      count: 3,
    });
  });
});

describe("contractor notes", () => {
  it("anyone can add; only the author edits or deletes; removed with the contractor", async () => {
    const { addVendorNote, deleteVendorNote, listVendorNotes, updateVendorNote } =
      await import("./vendor-notes");
    const v = await createVendor(vendor("Ace"));
    const a = await addVendorNote(v.id, "  Called, back on Tuesday  ", me);
    await addVendorNote(v.id, "Ask for Sam", other);
    expect(a).toMatchObject({ body: "Called, back on Tuesday", authorName: "Chris" });
    expect((await listVendorNotes(v.id)).map((n) => n.body)).toEqual([
      "Ask for Sam",
      "Called, back on Tuesday",
    ]);

    await expect(addVendorNote(v.id, "   ", me)).rejects.toThrow("Write something first");
    await expect(addVendorNote("33333333-3333-4333-8333-333333333333", "x", me)).rejects.toThrow(
      "Contractor not found",
    );
    await expect(updateVendorNote(a.id, "nope", other)).rejects.toThrow("your own");
    await expect(deleteVendorNote(a.id, other)).rejects.toThrow("your own");
    expect((await updateVendorNote(a.id, "Back Wednesday", me)).body).toBe("Back Wednesday");
    await deleteVendorNote(a.id, me);
    expect(await listVendorNotes(v.id)).toHaveLength(1);

    await deleteVendor(v.id);
    expect(await listVendorNotes(v.id)).toEqual([]);
  });
});
