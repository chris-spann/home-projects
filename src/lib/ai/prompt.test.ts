import type Anthropic from "@anthropic-ai/sdk";
import { describe, expect, it } from "vitest";
import type { ChatMessage } from "@/lib/types";
import { buildMessages, extractReply, MAX_HISTORY, trimHistory } from "./prompt";

let n = 0;
function msg(
  role: ChatMessage["role"],
  body: string,
  authorName: string | null = null,
): ChatMessage {
  n++;
  return {
    id: `m${n}`,
    issueId: "t",
    role,
    authorId: role === "user" ? "u1" : null,
    authorName,
    body,
    sources: [],
    createdAt: new Date(Date.UTC(2026, 11, 1, 0, n)).toISOString(),
  };
}

describe("buildMessages", () => {
  it("opens with the context and photos, then the thread with askers named", () => {
    const messages = buildMessages(
      "CTX",
      [{ mediaType: "image/jpeg", data: "QUJD" }],
      [
        msg("user", "What's next?", "Ann"),
        msg("assistant", "Step 3."),
        msg("user", "Which wrench?", "Bo"),
      ],
    );
    expect(messages).toHaveLength(4);
    expect(messages[0]).toEqual({
      role: "user",
      content: [
        { type: "text", text: "<context>\nCTX\n</context>" },
        { type: "image", source: { type: "base64", media_type: "image/jpeg", data: "QUJD" } },
      ],
    });
    expect(messages[1]).toEqual({ role: "user", content: "Ann asks:\nWhat's next?" });
    expect(messages[2]).toEqual({ role: "assistant", content: "Step 3." });
    expect(messages[3]).toEqual({ role: "user", content: "Bo asks:\nWhich wrench?" });
  });

  it("keeps the recent thread, starting on a question", () => {
    const thread = Array.from({ length: MAX_HISTORY + 5 }, (_, i) =>
      msg(i % 2 === 0 ? "user" : "assistant", `#${i}`, "Ann"),
    );
    const kept = trimHistory(thread);
    expect(kept.length).toBeLessThanOrEqual(MAX_HISTORY);
    expect(kept[0].role).toBe("user");
    expect(kept.at(-1)!.body).toBe(`#${MAX_HISTORY + 4}`);
    expect(trimHistory([msg("assistant", "orphan")])).toEqual([]);
  });
});

describe("extractReply", () => {
  const text = (t: string, citations: Anthropic.Beta.BetaTextCitation[] | null = null) =>
    ({ type: "text", text: t, citations }) as Anthropic.Beta.BetaTextBlock;
  const search = {
    type: "server_tool_use",
    id: "s",
    name: "web_search",
    input: {},
  } as unknown as Anthropic.Beta.BetaContentBlock;
  const cite = (url: string, title: string | null) =>
    ({
      type: "web_search_result_location",
      url,
      title,
      cited_text: "",
      encrypted_index: "",
    }) as Anthropic.Beta.BetaTextCitation;

  it("joins text, breaking paragraphs around searches, and collects cited pages once", () => {
    const reply = extractReply([
      text("Let me check the spec."),
      search,
      text("The drain is "),
      text("1-1/4 inch", [cite("https://a.example/spec", "Spec sheet")]),
      text(" per the manual.", [
        cite("https://a.example/spec", "Spec sheet"),
        cite("https://b.example", null),
      ]),
    ]);
    expect(reply.text).toBe("Let me check the spec.\n\nThe drain is 1-1/4 inch per the manual.");
    expect(reply.sources).toEqual([
      { url: "https://a.example/spec", title: "Spec sheet" },
      { url: "https://b.example", title: null },
    ]);
  });

  it("runs text on across a fallback block", () => {
    const fallback = { type: "fallback" } as unknown as Anthropic.Beta.BetaContentBlock;
    expect(extractReply([text("Half "), fallback, text("and half.")]).text).toBe("Half and half.");
  });
});
