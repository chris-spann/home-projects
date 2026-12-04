// The newline-delimited JSON events POST /api/issues/<id>/chat streams back, one per line.
import type { ChatMessage } from "@/lib/types";

export type ChatEvent =
  /** The question as saved (first line). */
  | { type: "question"; message: ChatMessage }
  /** More of Claude's answer. */
  | { type: "text"; text: string }
  /** What Claude is busy with, e.g. "Searching the web…". */
  | { type: "status"; text: string }
  /** Keep-alive; ignore. */
  | { type: "ping" }
  /** The finished answer as saved (replaces the streamed text). */
  | { type: "reply"; message: ChatMessage }
  /** Nothing more is coming. The question is saved; the answer isn't. */
  | { type: "error"; error: string };

/** Splits a growing text buffer into complete events plus the unfinished remainder. */
export function parseChatEvents(buffer: string): { events: ChatEvent[]; rest: string } {
  const lines = buffer.split("\n");
  const rest = lines.pop() ?? "";
  const events: ChatEvent[] = [];
  for (const line of lines) {
    if (!line.trim()) continue;
    try {
      events.push(JSON.parse(line) as ChatEvent);
    } catch {
      // a garbled line; skip it rather than lose the rest
    }
  }
  return { events, rest };
}
