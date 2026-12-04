// The "Ask Claude" thread on an issue: one conversation per issue, shared by the household.
// Messages are only ever appended; they go away with their issue (see deleteIssue).
import { asc, eq } from "drizzle-orm";
import * as t from "@/lib/db/schema";
import type { ChatMessage, ChatSource } from "@/lib/types";
import { getRepoDb, isUuid } from "./db";
import { NotFoundError, ValidationError } from "./errors";
import { userNameMap } from "./notes";

/** Longest question a person can send. Claude's replies aren't limited here. */
export const MAX_QUESTION = 8_000;

function parseSources(raw: string | null): ChatSource[] {
  if (!raw) return [];
  try {
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.flatMap((s) =>
      s && typeof s === "object" && typeof (s as ChatSource).url === "string"
        ? [{ url: (s as ChatSource).url, title: (s as ChatSource).title ?? null }]
        : [],
    );
  } catch {
    return [];
  }
}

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
    sources: parseSources(r.sources),
    createdAt: r.createdAt.toISOString(),
  };
}

/** Oldest first. */
export async function listChatMessages(issueId: string): Promise<ChatMessage[]> {
  if (!isUuid(issueId)) return [];
  const db = await getRepoDb();
  const rows = await db
    .select()
    .from(t.chatMessages)
    .where(eq(t.chatMessages.issueId, issueId))
    .orderBy(asc(t.chatMessages.createdAt), asc(t.chatMessages.id));
  return rows.map((r) => toChatMessage(r, new Map()));
}

/** The thread with askers' names filled in. */
export async function getChatThread(issueId: string): Promise<ChatMessage[]> {
  const db = await getRepoDb();
  const [messages, names] = await Promise.all([listChatMessages(issueId), userNameMap(db)]);
  return messages.map((m) => ({
    ...m,
    authorName: m.authorId ? (names.get(m.authorId) ?? null) : null,
  }));
}

export async function addChatMessage(input: {
  issueId: string;
  role: "user" | "assistant";
  authorId: string | null;
  body: string;
  sources?: ChatSource[];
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
  if (input.role === "user") {
    if (!input.authorId) throw new ValidationError("A question needs an author");
    if (body.length > MAX_QUESTION) throw new ValidationError("That question is too long");
  }
  const sources = input.sources?.length ? JSON.stringify(input.sources) : null;
  const [row] = await db
    .insert(t.chatMessages)
    .values({
      issueId: input.issueId,
      role: input.role,
      authorId: input.role === "user" ? input.authorId : null,
      body,
      sources,
    })
    .returning();
  return toChatMessage(row, await userNameMap(db));
}
