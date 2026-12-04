// Talking to Claude for the "Ask Claude" panel: one streamed answer, which may take several API
// calls: web searches (run by Anthropic, resumed when a long one pauses), and our own tools
// (run here through `runTool`, then the answer continues). Server-side refusal fallback is on.
import "server-only";
import Anthropic from "@anthropic-ai/sdk";
import type { ChatSource } from "@/lib/types";
import { extractReply } from "./prompt";

export const CHAT_MODEL = "claude-opus-5-5";
/** API calls one answer may take (tool rounds plus resumed searches). */
const MAX_CALLS = 8;
/** Web searches allowed per API call. */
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

/** Token and search counts for one answer, summed over every API call it took. */
export interface ReplyUsage {
  model: string;
  inputTokens: number;
  outputTokens: number;
  cacheWriteTokens: number;
  cacheReadTokens: number;
  webSearches: number;
}

export interface Reply {
  text: string;
  sources: ChatSource[];
  stopReason: Anthropic.Beta.BetaStopReason | null;
  usage: ReplyUsage;
}

export interface ToolOutcome {
  content: string | Anthropic.Beta.BetaToolResultBlockParam["content"];
  isError?: boolean;
}

function addUsage(total: ReplyUsage, message: Anthropic.Beta.BetaMessage): void {
  const u = message.usage;
  total.model = message.model;
  total.inputTokens += u.input_tokens;
  total.outputTokens += u.output_tokens;
  total.cacheWriteTokens += u.cache_creation_input_tokens ?? 0;
  total.cacheReadTokens += u.cache_read_input_tokens ?? 0;
  total.webSearches += u.server_tool_use?.web_search_requests ?? 0;
}

const TOOL_STATUS: Record<string, string> = { view_photos: "Looking at the photos…" };

/**
 * Streams Claude's answer to the last question in `messages`, calling `onEvent` as text arrives
 * and `runTool` for each call to one of `tools`. Resolves with the finished reply. Rejects on API
 * errors, or with the SDK's abort error if `signal` fires.
 */
export async function streamReply({
  system,
  messages,
  tools,
  webSearchLocation,
  signal,
  onEvent,
  runTool,
}: {
  system: string;
  messages: Anthropic.Beta.BetaMessageParam[];
  tools: Anthropic.Beta.BetaTool[];
  webSearchLocation?: Anthropic.Beta.BetaUserLocation;
  signal?: AbortSignal;
  onEvent: (e: ReplyEvent) => void;
  runTool: (call: Anthropic.Beta.BetaToolUseBlock) => Promise<ToolOutcome>;
}): Promise<Reply> {
  const client = getClient();
  let convo = messages;
  const content: Anthropic.Beta.BetaContentBlock[] = [];
  const usage: ReplyUsage = {
    model: CHAT_MODEL,
    inputTokens: 0,
    outputTokens: 0,
    cacheWriteTokens: 0,
    cacheReadTokens: 0,
    webSearches: 0,
  };
  let wroteText = false;
  let gap = false; // a tool call (or thinking) came after some text: start a new paragraph
  let retried = false;

  for (let call = 0; ; call++) {
    let message: Anthropic.Beta.BetaMessage;
    try {
      const stream = client.beta.messages.stream(
        {
          model: CHAT_MODEL,
          max_tokens: 64000,
          // On a policy decline, the API re-runs the request on a fallback model of its choosing.
          betas: ["server-side-fallback-2026-07-01"],
          fallbacks: "default",
          thinking: { type: "adaptive" },
          output_config: { effort: "medium" },
          // Caches the context block and thread, so follow-up questions are cheaper.
          cache_control: { type: "ephemeral" },
          system,
          tools: [
            ...tools,
            {
              type: "web_search_20260209",
              name: "web_search",
              max_uses: MAX_SEARCHES,
              ...(webSearchLocation && { user_location: webSearchLocation }),
            },
          ],
          messages: convo,
        },
        { signal },
      );

      for await (const event of stream) {
        if (event.type === "content_block_start") {
          const block = event.content_block;
          if (block.type === "server_tool_use") {
            onEvent({ type: "status", text: "Searching the web…" });
          } else if (block.type === "tool_use") {
            onEvent({ type: "status", text: TOOL_STATUS[block.name] ?? "Drafting a suggestion…" });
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
      message = await stream.finalMessage();
    } catch (err) {
      // API errors and aborts go to the caller. Anything else here is a stream that broke mid-way
      // (a dropped connection, a tool input that didn't parse): re-issue this call once.
      if (err instanceof Anthropic.APIError || retried) throw err;
      retried = true;
      call--;
      continue;
    }
    content.push(...message.content);
    addUsage(usage, message);
    const done = () => ({ ...extractReply(content), stopReason: message.stop_reason, usage });
    if (call + 1 >= MAX_CALLS) return done();

    if (message.stop_reason === "pause_turn") {
      // A long server-tool turn paused; send it back as-is and the API carries on.
      convo = [...convo, { role: "assistant", content: message.content }];
      continue;
    }
    if (message.stop_reason === "tool_use") {
      const calls = message.content.filter(
        (b): b is Anthropic.Beta.BetaToolUseBlock => b.type === "tool_use",
      );
      const results: Anthropic.Beta.BetaToolResultBlockParam[] = [];
      for (const c of calls) {
        const outcome =
          c.input && typeof c.input === "object"
            ? await runTool(c)
            : {
                content: "INVALID_JSON: the input wasn't a JSON object. Try again.",
                isError: true,
              };
        results.push({
          type: "tool_result",
          tool_use_id: c.id,
          content: outcome.content,
          ...(outcome.isError && { is_error: true }),
        });
      }
      convo = [
        ...convo,
        { role: "assistant", content: message.content },
        { role: "user", content: results },
      ];
      continue;
    }
    // end_turn, max_tokens (with or without a half-written tool call: never run that), refusal.
    return done();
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
