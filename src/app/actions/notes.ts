"use server";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireUser } from "@/lib/auth/session";
import { addNote, deleteNote, updateNote } from "@/lib/repo";
import { describeError } from "@/lib/repo/action-support";
import type { Note } from "@/lib/types";
import type { ActionResult } from "./result";

const id = z.string().uuid();
const body = z.string().max(20_000, "That note is too long");

async function run<T>(action: string, fn: () => Promise<T>): Promise<ActionResult<T>> {
  try {
    const data = await fn();
    revalidatePath("/", "layout");
    return { ok: true, data };
  } catch (err) {
    return { ok: false, error: await describeError(err, action) };
  }
}

export async function addNoteAction(issueId: string, text: string): Promise<ActionResult<Note>> {
  const user = await requireUser();
  return run("addNote", () => addNote(id.parse(issueId), body.parse(text), user.id));
}

export async function updateNoteAction(noteId: string, text: string): Promise<ActionResult<Note>> {
  const user = await requireUser();
  return run("updateNote", () => updateNote(id.parse(noteId), body.parse(text), user.id));
}

export async function deleteNoteAction(noteId: string): Promise<ActionResult> {
  const user = await requireUser();
  return run("deleteNote", async () => {
    await deleteNote(id.parse(noteId), user.id);
  });
}
