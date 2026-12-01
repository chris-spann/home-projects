import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import type { Db } from "@/lib/db/client";
import { createUser, setDbForTests } from "@/lib/repo";
import { resetTestDb, setupTestDb } from "@/lib/repo/test-utils";
import type { User } from "@/lib/types";

const { revalidatePath, currentUser } = vi.hoisted(() => ({
  revalidatePath: vi.fn(),
  currentUser: { value: null as User | null },
}));
vi.mock("next/cache", () => ({ revalidatePath }));
vi.mock("@/lib/auth/session", () => ({
  requireUser: async () => {
    if (!currentUser.value) throw new Error("NEXT_REDIRECT");
    return currentUser.value;
  },
}));

const { addLinkAction, createIssueAction, deleteIssueAction, updateIssueAction, moveIssueAction } =
  await import("./issues");
const { createRoomAction, createVendorAction, updateVendorAction, addQuoteAction } =
  await import("./catalog");

let db: Db;
beforeAll(async () => {
  db = await setupTestDb();
});
afterAll(() => setDbForTests(null));
beforeEach(async () => {
  await resetTestDb(db);
  revalidatePath.mockClear();
  currentUser.value = await createUser({ email: "dev@local", name: "Dev", passwordHash: "x" });
});

async function issue(title: string) {
  const r = await createIssueAction({ type: "task", title });
  if (!r.ok) throw new Error(r.error);
  return r.data;
}

describe("issue actions", () => {
  it("creates a task and revalidates", async () => {
    const r = await createIssueAction({ type: "task", title: "Paint" });
    expect(r).toMatchObject({ ok: true, data: { title: "Paint", key: 1 } });
    expect(revalidatePath).toHaveBeenCalledWith("/", "layout");
  });

  it("returns zod validation errors readably and does not revalidate", async () => {
    expect(await createIssueAction({ type: "task", title: "" })).toEqual({
      ok: false,
      error: "Title is required",
    });
    expect(await updateIssueAction("not-an-id", { title: "x" })).toEqual({
      ok: false,
      error: "Invalid id",
    });
    const i = await issue("x");
    revalidatePath.mockClear();
    expect(await updateIssueAction(i.id, { estCostCents: 1.5 })).toEqual({
      ok: false,
      error: "Estimated cost must be a whole number",
    });
    expect(revalidatePath).not.toHaveBeenCalled();
  });

  it("maps repo validation and not-found errors", async () => {
    expect(await createIssueAction({ type: "subtask", title: "Orphan" })).toEqual({
      ok: false,
      error: "A subtask needs a parent task",
    });
    expect(await deleteIssueAction("6b0a2b4e-0000-4000-8000-000000000000")).toEqual({
      ok: false,
      error: "Task not found",
    });
  });

  it("names the issues in a cycle error", async () => {
    const a = await issue("Demo");
    const b = await issue("Electrical");
    const c = await issue("Drywall");
    expect((await addLinkAction(a.id, b.id, "blocks")).ok).toBe(true);
    expect((await addLinkAction(b.id, c.id, "blocks")).ok).toBe(true);
    expect(await addLinkAction(c.id, a.id, "blocks")).toEqual({
      ok: false,
      error: "That would create a loop: “Drywall” → “Demo” → “Electrical” → “Drywall”",
    });
    expect(await addLinkAction(a.id, a.id, "blocks")).toEqual({
      ok: false,
      error: "“Demo” can't block itself",
    });
  });

  it("deletes and moves", async () => {
    const a = await issue("A");
    const b = await issue("B");
    expect((await moveIssueAction(b.id, null, a.id)).ok).toBe(true);
    expect(await deleteIssueAction(a.id)).toEqual({ ok: true, data: undefined });
  });

  it("propagates auth failures (e.g. redirects) instead of swallowing them", async () => {
    currentUser.value = null;
    await expect(createIssueAction({ type: "task", title: "x" })).rejects.toThrow("NEXT_REDIRECT");
  });
});

describe("catalog actions", () => {
  it("creates rooms and vendors with validation", async () => {
    expect(await createRoomAction({ name: "Kitchen", color: "#2563eb" })).toMatchObject({
      ok: true,
      data: { name: "Kitchen" },
    });
    expect(await createRoomAction({ name: "x", color: "red" })).toEqual({
      ok: false,
      error: "Color must be a hex value like #2563eb",
    });
    const v = await createVendorAction({
      name: "Sparky",
      trade: "Electrician",
      phone: null,
      email: "",
      website: null,
      notes: null,
    });
    expect(v).toMatchObject({ ok: true, data: { name: "Sparky", email: null } });
    if (!v.ok) return;
    expect(await updateVendorAction(v.data.id, { email: "nope" })).toEqual({
      ok: false,
      error: "Email must be a valid address",
    });
    expect(
      await updateVendorAction(v.data.id, {
        preferredContact: "fax" as unknown as "call",
      }),
    ).toEqual({ ok: false, error: "Pick call, text, email or website" });
    expect(await updateVendorAction(v.data.id, { preferredContact: "call" })).toMatchObject({
      ok: true,
      data: { preferredContact: "call" },
    });
    expect(await updateVendorAction(v.data.id, { phone: "555" })).toMatchObject({
      ok: true,
      data: { trade: "Electrician", phone: "555" },
    });
  });

  it("adds quotes", async () => {
    const i = await issue("Deck");
    const v = await createVendorAction({
      name: "Decks Inc",
      trade: null,
      phone: null,
      email: null,
      website: null,
      notes: null,
    });
    if (!v.ok) throw new Error(v.error);
    expect(
      await addQuoteAction({ issueId: i.id, vendorId: v.data.id, amountCents: 100 }),
    ).toMatchObject({ ok: true, data: { vendorName: "Decks Inc", status: "pending" } });
  });
});
