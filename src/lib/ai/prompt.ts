// The words around a question to Claude: the standing instructions, and how the context block,
// photos and the issue's saved thread become one Messages API request. Pure, for testing.
import type Anthropic from "@anthropic-ai/sdk";
import type { ChatMessage, ChatSource } from "@/lib/types";

/** Image types the Messages API accepts. */
export const CLAUDE_IMAGE_TYPES = ["image/jpeg", "image/png", "image/gif", "image/webp"] as const;
export type ClaudeImageType = (typeof CLAUDE_IMAGE_TYPES)[number];

export function isClaudeImageType(contentType: string): contentType is ClaudeImageType {
  return (CLAUDE_IMAGE_TYPES as readonly string[]).includes(contentType);
}

/** Earlier messages sent back with each question; older ones drop off. */
export const MAX_HISTORY = 40;

export const SYSTEM_PROMPT = `You are the "Ask Claude" helper in Home Projects, an app a household uses to plan and track work on their house: renovations, repairs and recurring maintenance. Projects contain tasks, and tasks contain subtasks.

Each conversation belongs to one item (a project, task or subtask): the page the person is looking at. A <context> block at the start describes it as of right now: the item, its description, where it sits in its project, the progress and status of everything in the project, notes, change history, quotes, contractors, and any photos. Trust it over anything said earlier in the conversation, which may describe an older state.

How to help:
- The description is usually the plan, often step by step. When someone asks what to do next or how to do a step, work out which step they're on from the progress, status, notes and history, and say which step you think it is. Walk them through it concretely: tools, materials, order of work, how to check it's right, and common mistakes.
- Use the project tree to answer about the bigger picture: what's blocking this, what to do first, what's overdue, whether the budget is on track.
- Look closely at any photos and refer to them by number ("in image 2…").
- Search the web for things that depend on specifics or change over time: product specs, manuals, building code requirements, current prices, local rules. Prefer manufacturers, code bodies and reputable trade sources. You don't need to search for general know-how.
- Be honest about safety and about when a job needs a licensed professional or a permit (gas, main-panel electrical, structural changes, and anything your local code requires). Still explain the job, so they can talk to a contractor knowledgeably.
- You can't change anything in the app. When something should be updated (progress, status, a note, new subtasks for steps), say what to change and they'll do it.

Several people in the household share this thread. Each question starts with the asker's name. Answer the latest question.

Write for a phone screen: lead with the answer, keep it tight, and use short paragraphs, numbered steps for procedures, and bullet lists. Use Markdown for lists and **bold** only; no tables and no headings unless a long answer truly needs them. Give US units unless the context suggests otherwise.`;

export interface ChatImage {
  mediaType: ClaudeImageType;
  /** Base64, no newlines. */
  data: string;
}

/** The saved thread, trimmed to the last MAX_HISTORY messages and starting with a question. */
export function trimHistory(thread: ChatMessage[]): ChatMessage[] {
  const recent = thread.slice(-MAX_HISTORY);
  const firstQuestion = recent.findIndex((m) => m.role === "user");
  return firstQuestion === -1 ? [] : recent.slice(firstQuestion);
}

function questionText(m: ChatMessage): string {
  return `${m.authorName ?? "Someone"} asks:\n${m.body}`;
}

/**
 * The messages for one request. The first user turn carries the context block and photos, then
 * the thread follows (oldest first, ending with the new question). Consecutive turns from the
 * same role are fine: the API merges them.
 */
export function buildMessages(
  context: string,
  images: ChatImage[],
  thread: ChatMessage[],
): Anthropic.Beta.BetaMessageParam[] {
  const opening: Anthropic.Beta.BetaContentBlockParam[] = [
    { type: "text", text: `<context>\n${context}\n</context>` },
    ...images.map((img): Anthropic.Beta.BetaImageBlockParam => ({
      type: "image",
      source: { type: "base64", media_type: img.mediaType, data: img.data },
    })),
  ];
  const turns = trimHistory(thread).map((m): Anthropic.Beta.BetaMessageParam =>
    m.role === "user"
      ? { role: "user", content: questionText(m) }
      : { role: "assistant", content: m.body },
  );
  return [{ role: "user", content: opening }, ...turns];
}

/**
 * The visible reply in a finished response: its text blocks in order (a blank line where a web
 * search came between two of them) and the pages it cited, each once.
 */
export function extractReply(content: Anthropic.Beta.BetaContentBlock[]): {
  text: string;
  sources: ChatSource[];
} {
  let text = "";
  let gap = false;
  const sources = new Map<string, ChatSource>();
  for (const block of content) {
    // A fallback block marks where another model took over mid-reply; the text runs on.
    if (block.type === "fallback") continue;
    if (block.type !== "text") {
      if (text) gap = true;
      continue;
    }
    if (gap && block.text.trim()) {
      text = `${text.trimEnd()}\n\n${block.text.trimStart()}`;
      gap = false;
    } else {
      text += block.text;
    }
    for (const c of block.citations ?? []) {
      if (c.type === "web_search_result_location" && !sources.has(c.url)) {
        sources.set(c.url, { url: c.url, title: c.title ?? null });
      }
    }
  }
  return { text: text.trim(), sources: [...sources.values()] };
}
