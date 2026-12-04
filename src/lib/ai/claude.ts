// Talking to Claude for the "Ask Claude" panel: one streamed reply, with web search, server-side
// refusal fallback, and resumption of long-running search turns.
import "server-only";
import Anthropic from "@anthropic-ai/sdk";
import type { ChatSource } from "@/lib/types";
import { extractReply } from "./prompt";

export const CHAT_MODEL = "claude-opus-5-5";
/** How many times a paused (long web-search) turn is resumed before we take what we have. */
const MAX_CONTINUATIONS = 3;
/** Web searches allowed per request. */
const MAX_SEARCHES = 5;

export class ClaudeNotConfiguredError extends Error {
  constructor() {
    super("Claude isn't set up yet: ANTHROPIC_API_KEY is missing on the server.");
  }
}

declare global {
  var __homeProjectsClaude: Anthropic | undefined;
}

function getClient(): Anthropic {
  if (!process.env.ANTHROPIC_API_KEY) throw new ClaudeNotConfiguredError();
  globalThis.__homeProjectsClaude ??= new Anthropic();
  return globalThis.__homeProjectsClaude;
}

export type ReplyEvent =
  | { type: "text"; text: string }
  /** Something the reply is busy with ("Searching the web…"), for the UI to show. */
  | { type: "status"; text: string };

export interface Reply {
  text: string;
  sources: ChatSource[];
  stopReason: Anthropic.Beta.BetaStopReason | null;
}

/**
 * Streams Claude's answer to the last question in `messages`, calling `onEvent` as text arrives.
 * Resolves with the finished reply. Rejects on API errors, or with the SDK's abort error if
 * `signal` fires.
 */
export async function streamReply({
  system,
  messages,
  signal,
  onEvent,
}: {
  system: string;
  messages: Anthropic.Beta.BetaMessageParam[];
  signal?: AbortSignal;
  onEvent: (e: ReplyEvent) => void;
}): Promise<Reply> {
  const client = getClient();
  let convo = messages;
  const content: Anthropic.Beta.BetaContentBlock[] = [];
  let wroteText = false;
  let gap = false; // a search (or thinking) came after some text: start a new paragraph

  for (let turn = 0; ; turn++) {
    const stream = client.beta.messages.stream(
      {
        model: CHAT_MODEL,
        max_tokens: 64000,
        // On a policy decline, the API re-runs the request on a fallback model of its choosing.
        betas: ["server-side-fallback-2026-07-01"],
        fallbacks: "default",
        thinking: { type: "adaptive" },
        output_config: { effort: "medium" },
        // Caches the context block, photos and thread, so follow-up questions are cheaper.
        cache_control: { type: "ephemeral" },
        system,
        tools: [{ type: "web_search_20260209", name: "web_search", max_uses: MAX_SEARCHES }],
        messages: convo,
      },
      { signal },
    );

    for await (const event of stream) {
      if (event.type === "content_block_start") {
        const block = event.content_block;
        if (block.type === "server_tool_use") {
          onEvent({ type: "status", text: "Searching the web…" });
        } else if (block.type === "thinking") {
          onEvent({ type: "status", text: "Thinking…" });
        }
        if (block.type !== "text" && block.type !== "fallback" && wroteText) gap = true;
      } else if (event.type === "content_block_delta" && event.delta.type === "text_delta") {
        let text = event.delta.text;
        if (gap && text.trim()) {
          text = `\n\n${text.trimStart()}`;
          gap = false;
        }
        if (text) {
          wroteText = true;
          onEvent({ type: "text", text });
        }
      }
    }

    const message = await stream.finalMessage();
    content.push(...message.content);
    if (message.stop_reason === "pause_turn" && turn < MAX_CONTINUATIONS) {
      // A long server-tool turn paused; send it back as-is and the API carries on.
      convo = [...convo, { role: "assistant", content: message.content }];
      continue;
    }
    return { ...extractReply(content), stopReason: message.stop_reason };
  }
}

/** True for errors worth telling the user to simply try again. */
export function isTransientClaudeError(err: unknown): boolean {
  return (
    err instanceof Anthropic.RateLimitError ||
    err instanceof Anthropic.InternalServerError ||
    err instanceof Anthropic.APIConnectionError
  );
}

export { Anthropic };
