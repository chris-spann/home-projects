// Free-form notes on issues. Authors can edit and delete their own notes.
import { desc, eq } from "drizzle-orm";
import type { Db } from "@/lib/db/client";
import * as t from "@/lib/db/schema";
import type { Note } from "@/lib/types";
import { getRepoDb, isUuid } from "./db";
import { NotFoundError, ValidationError } from "./errors";

const MAX_NOTE = 20_000;

function toNote(r: typeof t.notes.$inferSelect, userNames: Map<string, string>): Note {
  return {
    id: r.id,
    issueId: r.issueId,
    authorId: r.authorId,
    authorName: userNames.get(r.authorId) ?? null,
    body: r.body,
    createdAt: r.createdAt.toISOString(),
    updatedAt: r.updatedAt.toISOString(),
  };
}

export function cleanBody(body: string): string {
  const trimmed = body.trim();
  if (!trimmed) throw new ValidationError("Write something first");
  if (trimmed.length > MAX_NOTE) throw new ValidationError("That note is too long");
  return trimmed;
}

export async function userNameMap(db: Db): Promise<Map<string, string>> {
  const rows = await db.select({ id: t.users.id, name: t.users.name }).from(t.users);
  return new Map(rows.map((u) => [u.id, u.name]));
}

/** Newest first. */
export async function listNotesFor(
  db: Db,
  issueId: string,
  userNames: Map<string, string>,
): Promise<Note[]> {
  if (!isUuid(issueId)) return [];
  const rows = await db
    .select()
    .from(t.notes)
    .where(eq(t.notes.issueId, issueId))
    .orderBy(desc(t.notes.createdAt));
  return rows.map((r) => toNote(r, userNames));
}

export async function addNote(issueId: string, body: string, authorId: string): Promise<Note> {
  const db = await getRepoDb();
  if (!isUuid(issueId)) throw new NotFoundError("Task not found");
  const exists = await db
    .select({ id: t.issues.id })
    .from(t.issues)
    .where(eq(t.issues.id, issueId))
    .limit(1);
  if (exists.length === 0) throw new NotFoundError("Task not found");
  const [row] = await db
    .insert(t.notes)
    .values({ issueId, authorId, body: cleanBody(body) })
    .returning();
  return toNote(row, await userNameMap(db));
}

async function ownNote(db: Db, id: string, actorId: string) {
  if (!isUuid(id)) throw new NotFoundError("Note not found");
  const [row] = await db.select().from(t.notes).where(eq(t.notes.id, id)).limit(1);
  if (!row) throw new NotFoundError("Note not found");
  if (row.authorId !== actorId) throw new ValidationError("You can only change your own notes");
  return row;
}

export async function updateNote(id: string, body: string, actorId: string): Promise<Note> {
  const db = await getRepoDb();
  await ownNote(db, id, actorId);
  const [row] = await db
    .update(t.notes)
    .set({ body: cleanBody(body), updatedAt: new Date() })
    .where(eq(t.notes.id, id))
    .returning();
  return toNote(row, await userNameMap(db));
}

export async function deleteNote(id: string, actorId: string): Promise<{ issueId: string }> {
  const db = await getRepoDb();
  const row = await ownNote(db, id, actorId);
  await db.delete(t.notes).where(eq(t.notes.id, id));
  return { issueId: row.issueId };
}
