// The "Ask Claude" thread on an issue: one conversation per issue, shared by the household.
// Messages are appended; the only later change is marking a suggestion applied or dismissed.
// They go away with their issue (see deleteIssue).
import { and, asc, eq } from "drizzle-orm";
import * as t from "@/lib/db/schema";
import type { ChatMessage, ChatProposal, ChatSource } from "@/lib/types";
import { getRepoDb, isUuid } from "./db";
import { NotFoundError, ValidationError } from "./errors";
import { userNameMap } from "./notes";

/** Longest question a person can send. Claude's replies aren't limited here. */
export const MAX_QUESTION = 8_000;
/** Photos one question can carry. */
export const MAX_QUESTION_PHOTOS = 4;

function parseJsonArray<T>(raw: string | null, keep: (x: unknown) => x is T): T[] {
  if (!raw) return [];
  try {
    const parsed: unknown = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.filter(keep) : [];
  } catch {
    return [];
  }
}

const isSource = (s: unknown): s is ChatSource =>
  !!s && typeof s === "object" && typeof (s as ChatSource).url === "string";
const isString = (s: unknown): s is string => typeof s === "string";
const isProposal = (p: unknown): p is ChatProposal =>
  !!p && typeof p === "object" && typeof (p as ChatProposal).id === "string" && "kind" in p;

const json = <T>(list: T[] | undefined) => (list?.length ? JSON.stringify(list) : null);

function toChatMessage(
  r: typeof t.chatMessages.$inferSelect,
  userNames: Map<string, string>,
): ChatMessage {
  return {
    id: r.id,
    issueId: r.issueId,
    role: r.role,
    authorId: r.authorId,
    authorName: r.authorId ? (userNames.get(r.authorId) ?? null) : null,
    body: r.body,
    sources: parseJsonArray(r.sources, isSource).map((s) => ({
      url: s.url,
      title: s.title ?? null,
    })),
    attachmentIds: parseJsonArray(r.attachmentIds, isString),
    proposals: parseJsonArray(r.proposals, isProposal),
    createdAt: r.createdAt.toISOString(),
  };
}

/** The thread, oldest first, with askers' names filled in. */
export async function getChatThread(issueId: string): Promise<ChatMessage[]> {
  if (!isUuid(issueId)) return [];
  const db = await getRepoDb();
  const [rows, names] = await Promise.all([
    db
      .select()
      .from(t.chatMessages)
      .where(eq(t.chatMessages.issueId, issueId))
      .orderBy(asc(t.chatMessages.createdAt), asc(t.chatMessages.id)),
    userNameMap(db),
  ]);
  return rows.map((r) => toChatMessage(r, names));
}

export async function getChatMessage(id: string): Promise<ChatMessage | null> {
  if (!isUuid(id)) return null;
  const db = await getRepoDb();
  const [row] = await db.select().from(t.chatMessages).where(eq(t.chatMessages.id, id)).limit(1);
  return row ? toChatMessage(row, await userNameMap(db)) : null;
}

export async function addChatMessage(input: {
  issueId: string;
  role: "user" | "assistant";
  authorId: string | null;
  body: string;
  sources?: ChatSource[];
  /** Photos on the issue attached to a question. */
  attachmentIds?: string[];
  proposals?: ChatProposal[];
}): Promise<ChatMessage> {
  const db = await getRepoDb();
  if (!isUuid(input.issueId)) throw new NotFoundError("Task not found");
  const exists = await db
    .select({ id: t.issues.id })
    .from(t.issues)
    .where(eq(t.issues.id, input.issueId))
    .limit(1);
  if (exists.length === 0) throw new NotFoundError("Task not found");

  const body = input.body.trim();
  if (!body) throw new ValidationError("Write something first");
  const photos = [...new Set(input.attachmentIds ?? [])];
  if (input.role === "user") {
    if (!input.authorId) throw new ValidationError("A question needs an author");
    if (body.length > MAX_QUESTION) throw new ValidationError("That question is too long");
    if (photos.length > MAX_QUESTION_PHOTOS) {
      throw new ValidationError(`Attach up to ${MAX_QUESTION_PHOTOS} photos`);
    }
    if (photos.length) {
      const owned = await db
        .select({ id: t.attachments.id })
        .from(t.attachments)
        .where(eq(t.attachments.issueId, input.issueId));
      const ids = new Set(owned.map((a) => a.id));
      if (photos.some((p) => !ids.has(p))) throw new ValidationError("Unknown photo");
    }
  }
  const [row] = await db
    .insert(t.chatMessages)
    .values({
      issueId: input.issueId,
      role: input.role,
      authorId: input.role === "user" ? input.authorId : null,
      body,
      sources: json(input.sources),
      attachmentIds: input.role === "user" ? json(photos) : null,
      proposals: input.role === "assistant" ? json(input.proposals) : null,
    })
    .returning();
  return toChatMessage(row, await userNameMap(db));
}

/**
 * Marks a suggestion applied or dismissed, recording who did it. Throws if it was already
 * resolved (say, by someone else a moment ago), so it's never applied twice.
 */
export async function resolveChatProposal(
  messageId: string,
  proposalId: string,
  status: "applied" | "dismissed",
  actorId: string,
): Promise<{ message: ChatMessage; proposal: ChatProposal }> {
  const db = await getRepoDb();
  const message = await getChatMessage(messageId);
  if (!message || message.role !== "assistant") throw new NotFoundError("Suggestion not found");
  const proposal = message.proposals.find((p) => p.id === proposalId);
  if (!proposal) throw new NotFoundError("Suggestion not found");
  if (proposal.status !== "pending") {
    throw new ValidationError(
      `${proposal.resolvedByName ?? "Someone"} already ${proposal.status} this suggestion`,
    );
  }
  const names = await userNameMap(db);
  const resolved: ChatProposal = {
    ...proposal,
    status,
    resolvedByName: names.get(actorId) ?? null,
    resolvedAt: new Date().toISOString(),
  };
  const proposals = message.proposals.map((p) => (p.id === proposalId ? resolved : p));
  await db
    .update(t.chatMessages)
    .set({ proposals: JSON.stringify(proposals) })
    .where(and(eq(t.chatMessages.id, messageId), eq(t.chatMessages.role, "assistant")));
  return { message: { ...message, proposals }, proposal: resolved };
}

/** Puts a suggestion back to pending: used when applying it failed after it was claimed. */
export async function reopenChatProposal(messageId: string, proposalId: string): Promise<void> {
  const db = await getRepoDb();
  const message = await getChatMessage(messageId);
  if (!message) return;
  const proposals = message.proposals.map((p) =>
    p.id === proposalId
      ? { ...p, status: "pending" as const, resolvedByName: null, resolvedAt: null }
      : p,
  );
  await db
    .update(t.chatMessages)
    .set({ proposals: JSON.stringify(proposals) })
    .where(eq(t.chatMessages.id, messageId));
}
