"use server";
// Actions behind the "Ask Claude" panel: applying or dismissing Claude's suggestions, saving an
// answer as a note, and the household's home profile. Every change is made as the signed-in
// user, so it shows in the item's history under their name.
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireUser } from "@/lib/auth/session";
import { applyProposal } from "@/lib/ai/apply";
import * as repo from "@/lib/repo";
import { describeError, parse } from "@/lib/repo/action-support";
import type { ChatMessage, HomeProfile, Note } from "@/lib/types";
import type { ActionResult } from "./result";

const id = z.uuid();

/** Makes the change Claude suggested, then marks the suggestion applied. */
export async function applyChatProposalAction(
  messageId: string,
  proposalId: string,
): Promise<ActionResult<ChatMessage>> {
  const user = await requireUser();
  if (!id.safeParse(messageId).success) return { ok: false, error: "Suggestion not found" };
  let claimed: Awaited<ReturnType<typeof repo.resolveChatProposal>>;
  try {
    // Claim it first, so two people pressing Apply at once can't both apply it.
    claimed = await repo.resolveChatProposal(messageId, proposalId, "applied", user.id);
  } catch (err) {
    return { ok: false, error: await describeError(err, "applyChatProposal") };
  }
  try {
    await applyProposal(claimed.message.issueId, claimed.proposal, user.id);
  } catch (err) {
    await repo.reopenChatProposal(messageId, proposalId);
    return { ok: false, error: await describeError(err, "applyChatProposal") };
  }
  revalidatePath("/", "layout");
  return { ok: true, data: claimed.message };
}

export async function dismissChatProposalAction(
  messageId: string,
  proposalId: string,
): Promise<ActionResult<ChatMessage>> {
  const user = await requireUser();
  if (!id.safeParse(messageId).success) return { ok: false, error: "Suggestion not found" };
  try {
    const { message } = await repo.resolveChatProposal(messageId, proposalId, "dismissed", user.id);
    return { ok: true, data: message };
  } catch (err) {
    return { ok: false, error: await describeError(err, "dismissChatProposal") };
  }
}

/** Saves one of Claude's answers as a note on its item, with its sources. */
export async function saveAnswerAsNoteAction(messageId: string): Promise<ActionResult<Note>> {
  const user = await requireUser();
  if (!id.safeParse(messageId).success) return { ok: false, error: "Answer not found" };
  try {
    const message = await repo.getChatMessage(messageId);
    if (!message || message.role !== "assistant") throw new repo.NotFoundError("Answer not found");
    const sources = message.sources.map((s) => `- ${s.title ? `${s.title}: ` : ""}${s.url}`);
    const body = [
      `From Ask Claude:\n\n${message.body}`,
      ...(sources.length ? [`Sources:\n${sources.join("\n")}`] : []),
    ].join("\n\n");
    const note = await repo.addNote(message.issueId, body, user.id);
    revalidatePath("/", "layout");
    return { ok: true, data: note };
  } catch (err) {
    return { ok: false, error: await describeError(err, "saveAnswerAsNote") };
  }
}

const homeSchema = z.object({
  city: z.string().max(100),
  region: z.string().max(100),
  postalCode: z.string().max(20),
  country: z.string().max(2),
  yearBuilt: z.number().int().nullable(),
  homeType: z.string().max(200),
  about: z.string().max(10_000, "That's too long (10,000 characters at most)"),
});

export async function saveHomeProfileAction(
  profile: HomeProfile,
): Promise<ActionResult<HomeProfile>> {
  const user = await requireUser();
  try {
    const saved = await repo.saveHomeProfile(parse(homeSchema, profile), user.id);
    revalidatePath("/house");
    return { ok: true, data: saved };
  } catch (err) {
    return { ok: false, error: await describeError(err, "saveHomeProfile") };
  }
}
