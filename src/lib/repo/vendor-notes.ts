// Notes about a contractor. Same rules as task notes: anyone can add, authors edit/delete their own.
import { desc, eq } from "drizzle-orm";
import type { Db } from "@/lib/db/client";
import * as t from "@/lib/db/schema";
import type { VendorNote } from "@/lib/types";
import { getRepoDb, isUuid } from "./db";
import { NotFoundError, ValidationError } from "./errors";
import { cleanBody, userNameMap } from "./notes";

function toNote(r: typeof t.vendorNotes.$inferSelect, names: Map<string, string>): VendorNote {
  return {
    id: r.id,
    vendorId: r.vendorId,
    authorId: r.authorId,
    authorName: names.get(r.authorId) ?? null,
    body: r.body,
    createdAt: r.createdAt.toISOString(),
    updatedAt: r.updatedAt.toISOString(),
  };
}

/** Newest first. */
export async function listVendorNotes(vendorId: string): Promise<VendorNote[]> {
  if (!isUuid(vendorId)) return [];
  const db = await getRepoDb();
  const [rows, names] = await Promise.all([
    db
      .select()
      .from(t.vendorNotes)
      .where(eq(t.vendorNotes.vendorId, vendorId))
      .orderBy(desc(t.vendorNotes.createdAt)),
    userNameMap(db),
  ]);
  return rows.map((r) => toNote(r, names));
}

export async function addVendorNote(
  vendorId: string,
  body: string,
  authorId: string,
): Promise<VendorNote> {
  const db = await getRepoDb();
  if (!isUuid(vendorId)) throw new NotFoundError("Contractor not found");
  const exists = await db
    .select({ id: t.vendors.id })
    .from(t.vendors)
    .where(eq(t.vendors.id, vendorId))
    .limit(1);
  if (exists.length === 0) throw new NotFoundError("Contractor not found");
  const [row] = await db
    .insert(t.vendorNotes)
    .values({ vendorId, authorId, body: cleanBody(body) })
    .returning();
  return toNote(row, await userNameMap(db));
}

async function ownNote(db: Db, id: string, actorId: string) {
  if (!isUuid(id)) throw new NotFoundError("Note not found");
  const [row] = await db.select().from(t.vendorNotes).where(eq(t.vendorNotes.id, id)).limit(1);
  if (!row) throw new NotFoundError("Note not found");
  if (row.authorId !== actorId) throw new ValidationError("You can only change your own notes");
  return row;
}

export async function updateVendorNote(
  id: string,
  body: string,
  actorId: string,
): Promise<VendorNote> {
  const db = await getRepoDb();
  await ownNote(db, id, actorId);
  const [row] = await db
    .update(t.vendorNotes)
    .set({ body: cleanBody(body), updatedAt: new Date() })
    .where(eq(t.vendorNotes.id, id))
    .returning();
  return toNote(row, await userNameMap(db));
}

export async function deleteVendorNote(id: string, actorId: string): Promise<void> {
  const db = await getRepoDb();
  await ownNote(db, id, actorId);
  await db.delete(t.vendorNotes).where(eq(t.vendorNotes.id, id));
}
