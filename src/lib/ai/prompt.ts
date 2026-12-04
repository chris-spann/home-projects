// The words around a question to Claude: the standing instructions, and how the context block
// and the issue's saved thread (with any photos people attached) become one Messages API
// request. Pure, for testing.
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
/** Photos attached to questions that are re-sent with the thread (the newest ones). */
export const MAX_THREAD_PHOTOS = 4;

export const SYSTEM_PROMPT = `You are the "Ask Claude" helper in Home Projects, an app a household uses to plan and track work on their house: renovations, repairs and recurring maintenance. Projects contain tasks, and tasks contain subtasks.

Each conversation belongs to one item (a project, task or subtask): the page the person is looking at. A <context> block at the start describes it as of right now: the house, the item, its description and checklist, where it sits in its project, the progress and status of everything in the project, notes, change history, quotes, contractors, and the photos on file. Trust it over anything said earlier in the conversation, which may describe an older state.

How to help:
- The description is usually the plan, often as numbered steps; <checklist> shows which are ticked. When someone asks what to do next or how to do a step, work out which step they're on from the checklist, progress, notes and history, and say which step you think it is. Walk them through it concretely: tools, materials, order of work, how to check it's right, and common mistakes.
- Use the project tree to answer about the bigger picture: what's blocking this, what to do first, what's overdue, whether the budget is on track.
- Use <house> for anything that depends on location, age or systems (codes, permits, climate, timing, what's likely behind a wall). If something important about the house is missing, say what you'd want to know.
- Photos on file aren't shown to you until you call view_photos. Look whenever a photo could help, and refer to what you see. Photos someone attaches to a question come with it.
- Search the web for things that depend on specifics or change over time: product specs, manuals, building code requirements, current prices, local rules. Prefer manufacturers, code bodies, extension services and reputable trade sources. You don't need to search for general know-how. When a fact comes from a page you found, link it inline as a Markdown link, e.g. [Tennessee 811](https://…).
- Be honest about safety and about when a job needs a licensed professional or a permit (gas, main-panel electrical, structural changes, and anything local code requires). Still explain the job, so they can talk to a contractor knowledgeably.
- You can't change anything yourself, but you can suggest changes with the update_item, add_subtasks, add_note, check_steps and add_quote tools. Each shows the household a card with an Apply button. Suggest one when it would clearly help: progress or ticked steps after they say what they've done, a note for a measurement or decision worth keeping, subtasks to turn a plan into trackable steps, a quote they mention. Don't suggest changes nobody asked for or that the conversation doesn't support, and don't repeat a card's contents in your text; a short mention is enough.

Several people in the household share this thread. Each question starts with the asker's name. Answer the latest question.

Write for a phone screen: lead with the answer, keep it tight, and use short paragraphs, numbered steps for procedures, and bullet lists. Use Markdown for lists, links and **bold** only; no tables and no headings unless a long answer truly needs them. Give US units unless <house> suggests otherwise.`;

export interface ChatImage {
  mediaType: ClaudeImageType;
  /** Base64, no newlines. */
  data: string;
}

/** A photo on the issue, loaded for Claude. */
export interface LoadedPhoto extends ChatImage {
  filename: string;
}

/** The saved thread, trimmed to the last MAX_HISTORY messages and starting with a question. */
export function trimHistory(thread: ChatMessage[]): ChatMessage[] {
  const recent = thread.slice(-MAX_HISTORY);
  const firstQuestion = recent.findIndex((m) => m.role === "user");
  return firstQuestion === -1 ? [] : recent.slice(firstQuestion);
}

/** Ids of the photos attached to questions that go back to Claude with this thread. */
export function threadPhotoIds(thread: ChatMessage[]): string[] {
  const ids = trimHistory(thread).flatMap((m) => (m.role === "user" ? m.attachmentIds : []));
  return [...new Set(ids)].slice(-MAX_THREAD_PHOTOS);
}

function questionContent(
  m: ChatMessage,
  photos: Map<string, LoadedPhoto>,
): string | Anthropic.Beta.BetaContentBlockParam[] {
  const text = `${m.authorName ?? "Someone"} asks:\n${m.body}`;
  if (!m.attachmentIds.length) return text;
  const blocks: Anthropic.Beta.BetaContentBlockParam[] = [{ type: "text", text }];
  for (const id of m.attachmentIds) {
    const photo = photos.get(id);
    if (photo) {
      blocks.push(
        { type: "text", text: `(Attached photo ${photo.filename}, id ${id}:)` },
        {
          type: "image",
          source: { type: "base64", media_type: photo.mediaType, data: photo.data },
        },
      );
    } else {
      blocks.push({
        type: "text",
        text: `(Attached a photo, id ${id}. It isn't included again here: call view_photos to look at it.)`,
      });
    }
  }
  return blocks;
}

/**
 * The messages for one request: the context block, then the thread (oldest first, ending with
 * the new question). `photos` holds the loaded images for photos attached to questions.
 * Consecutive turns from the same role are fine: the API merges them.
 */
export function buildMessages(
  context: string,
  thread: ChatMessage[],
  photos: Map<string, LoadedPhoto> = new Map(),
): Anthropic.Beta.BetaMessageParam[] {
  const turns = trimHistory(thread).map((m): Anthropic.Beta.BetaMessageParam =>
    m.role === "user"
      ? { role: "user", content: questionContent(m, photos) }
      : { role: "assistant", content: m.body },
  );
  return [{ role: "user", content: `<context>\n${context}\n</context>` }, ...turns];
}

const MD_LINK = /\[[^\]]*\]\((https?:\/\/[^)\s]+)\)/g;

/**
 * The visible reply in a finished response: its text blocks in order (a blank line where a tool
 * call came between two of them) and the web pages it relied on, each once. A page counts when
 * the text cites it, or links to it and it came back from a search, so a link Claude made up
 * never shows as a source.
 */
export function extractReply(content: Anthropic.Beta.BetaContentBlock[]): {
  text: string;
  sources: ChatSource[];
} {
  let text = "";
  let gap = false;
  const sources = new Map<string, ChatSource>();
  const found = new Map<string, string | null>(); // url -> title, from search results
  for (const block of content) {
    // A fallback block marks where another model took over mid-reply; the text runs on.
    if (block.type === "fallback") continue;
    if (block.type === "web_search_tool_result" && Array.isArray(block.content)) {
      for (const r of block.content) found.set(r.url, r.title ?? null);
    }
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
  for (const m of text.matchAll(MD_LINK)) {
    const url = m[1];
    if (found.has(url) && !sources.has(url)) sources.set(url, { url, title: found.get(url)! });
  }
  return { text: text.trim(), sources: [...sources.values()] };
}
