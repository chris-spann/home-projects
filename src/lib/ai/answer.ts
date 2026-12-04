// One question to Claude, start to finish: save the question, build the request (context,
// thread, attached photos), run Claude with its tools, then save the answer with its sources and
// suggestions and log what it cost. Used by POST /api/issues/[id]/chat.
import "server-only";
import type { ChatMessage, ChatProposal } from "@/lib/types";
import { addChatMessage, getChatThread, recordAiUsage } from "@/lib/repo";
import { Anthropic, streamReply, type ReplyEvent, type ReplyUsage } from "./claude";
import { estimateCostMicros } from "./cost";
import { gatherIssueContext, loadPhotos, searchLocation } from "./gather";
import { buildMessages, SYSTEM_PROMPT, threadPhotoIds } from "./prompt";
import { chatTools, isSuggestionTool, parseSuggestion, parseViewPhotos } from "./tools";

export const CUT_SHORT_NOTE =
  "\n\n_(Cut short: this answer was taking too long. Ask me to continue and I'll pick up from here.)_";
const REFUSED_TEXT = "Sorry, I can't help with that one.";
const EMPTY_TEXT = "I don't have an answer for that. Could you rephrase the question?";

export interface PendingAnswer {
  question: ChatMessage;
  /** Runs Claude and saves the answer. Rejects on API errors (nothing saved), except a deadline
   *  abort after some text was written, which saves what there is. */
  answer(opts: { signal?: AbortSignal; onEvent: (e: ReplyEvent) => void }): Promise<ChatMessage>;
}

/** Saves the question. Null when the issue doesn't exist. Throws ValidationError for bad input. */
export async function askClaude(input: {
  issueId: string;
  userId: string;
  question: string;
  photoIds: string[];
}): Promise<PendingAnswer | null> {
  const { issueId, userId } = input;
  const gathered = await gatherIssueContext(issueId);
  if (!gathered) return null;
  const question = await addChatMessage({
    issueId,
    role: "user",
    authorId: userId,
    body: input.question,
    attachmentIds: input.photoIds,
  });

  async function answer({
    signal,
    onEvent,
  }: {
    signal?: AbortSignal;
    onEvent: (e: ReplyEvent) => void;
  }): Promise<ChatMessage> {
    const { detail, vendors, home, context } = gathered!;
    const thread = await getChatThread(issueId);
    const { loaded } = await loadPhotos(detail.attachments, threadPhotoIds(thread));
    const messages = buildMessages(context, thread, loaded);
    const proposals: ChatProposal[] = [];
    let partial = "";

    const save = (body: string, extra: Partial<Parameters<typeof addChatMessage>[0]> = {}) =>
      addChatMessage({ issueId, role: "assistant", authorId: null, body, proposals, ...extra });
    const logUsage = (usage: ReplyUsage) =>
      recordAiUsage({
        issueId,
        userId,
        ...usage,
        costMicros: estimateCostMicros(usage),
      }).catch((err) => console.error("Couldn't record Claude usage", err));

    try {
      const reply = await streamReply({
        system: SYSTEM_PROMPT,
        messages,
        tools: chatTools(detail.issue.type),
        webSearchLocation: searchLocation(home),
        signal,
        onEvent: (e) => {
          if (e.type === "text") partial += e.text;
          onEvent(e);
        },
        runTool: async (call) => {
          if (call.name === "view_photos") {
            const ids = parseViewPhotos(call.input);
            if (!ids.ok) return { content: ids.error, isError: true };
            const { loaded: photos, problems } = await loadPhotos(detail.attachments, ids.value);
            const content: Anthropic.Beta.BetaToolResultBlockParam["content"] = [];
            for (const [id, p] of photos) {
              content.push(
                { type: "text", text: `${p.filename} (id ${id}):` },
                {
                  type: "image",
                  source: { type: "base64", media_type: p.mediaType, data: p.data },
                },
              );
            }
            for (const [id, why] of problems) content.push({ type: "text", text: `${id}: ${why}` });
            return { content, isError: photos.size === 0 };
          }
          if (isSuggestionTool(call.name)) {
            const parsed = parseSuggestion(call.name, call.input, { issue: detail.issue, vendors });
            if (!parsed.ok) return { content: parsed.error, isError: true };
            proposals.push({
              ...parsed.value.change,
              id: call.id,
              why: parsed.value.why,
              status: "pending",
              resolvedByName: null,
              resolvedAt: null,
            });
            return {
              content:
                "Shown to the household as a suggestion card with an Apply button. Not applied yet.",
            };
          }
          return { content: `Unknown tool ${call.name}`, isError: true };
        },
      });
      await logUsage(reply.usage);
      let text = reply.text;
      if (reply.stopReason === "refusal") text = text ? `${text}\n\n${REFUSED_TEXT}` : REFUSED_TEXT;
      else if (reply.stopReason === "max_tokens") text += CUT_SHORT_NOTE;
      if (!text) text = proposals.length ? "Here's a suggestion:" : EMPTY_TEXT;
      return await save(text, { sources: reply.sources });
    } catch (err) {
      if (err instanceof Anthropic.APIUserAbortError && partial.trim()) {
        return save(partial.trim() + CUT_SHORT_NOTE);
      }
      throw err;
    }
  }

  return { question, answer };
}
