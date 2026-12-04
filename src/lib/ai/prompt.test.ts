import type Anthropic from "@anthropic-ai/sdk";
import { describe, expect, it } from "vitest";
import type { ChatMessage } from "@/lib/types";
import {
  buildMessages,
  extractReply,
  MAX_HISTORY,
  MAX_THREAD_PHOTOS,
  threadPhotoIds,
  trimHistory,
  type LoadedPhoto,
} from "./prompt";

let n = 0;
function msg(
  role: ChatMessage["role"],
  body: string,
  authorName: string | null = null,
  attachmentIds: string[] = [],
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
    attachmentIds,
    proposals: [],
    createdAt: new Date(Date.UTC(2026, 11, 1, 0, n)).toISOString(),
  };
}

describe("buildMessages", () => {
  it("opens with the context, then the thread with askers named", () => {
    const messages = buildMessages("CTX", [
      msg("user", "What's next?", "Ann"),
      msg("assistant", "Step 3."),
      msg("user", "Which wrench?", "Bo"),
    ]);
    expect(messages).toEqual([
      { role: "user", content: "<context>\nCTX\n</context>" },
      { role: "user", content: "Ann asks:\nWhat's next?" },
      { role: "assistant", content: "Step 3." },
      { role: "user", content: "Bo asks:\nWhich wrench?" },
    ]);
  });

  it("sends attached photos with their question, or a note when they weren't loaded", () => {
    const photos = new Map<string, LoadedPhoto>([
      ["p1", { filename: "leak.jpg", mediaType: "image/jpeg", data: "QUJD" }],
    ]);
    const [, question] = buildMessages(
      "CTX",
      [msg("user", "What is this?", "Ann", ["p1", "p2"])],
      photos,
    );
    expect(question).toEqual({
      role: "user",
      content: [
        { type: "text", text: "Ann asks:\nWhat is this?" },
        { type: "text", text: "(Attached photo leak.jpg, id p1:)" },
        { type: "image", source: { type: "base64", media_type: "image/jpeg", data: "QUJD" } },
        {
          type: "text",
          text: "(Attached a photo, id p2. It isn't included again here: call view_photos to look at it.)",
        },
      ],
    });
  });

  it("keeps the recent thread, starting on a question, and its newest photos", () => {
    const thread = Array.from({ length: MAX_HISTORY + 5 }, (_, i) =>
      msg(i % 2 === 0 ? "user" : "assistant", `#${i}`, "Ann", i % 2 === 0 ? [`p${i}`] : []),
    );
    const kept = trimHistory(thread);
    expect(kept.length).toBeLessThanOrEqual(MAX_HISTORY);
    expect(kept[0].role).toBe("user");
    expect(kept.at(-1)!.body).toBe(`#${MAX_HISTORY + 4}`);
    expect(trimHistory([msg("assistant", "orphan")])).toEqual([]);

    const ids = threadPhotoIds(thread);
    expect(ids).toHaveLength(MAX_THREAD_PHOTOS);
    expect(ids.at(-1)).toBe(`p${MAX_HISTORY + 4}`);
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
  const results = (...pages: [string, string][]) =>
    ({
      type: "web_search_tool_result",
      tool_use_id: "s",
      content: pages.map(([url, title]) => ({ type: "web_search_result", url, title })),
    }) as unknown as Anthropic.Beta.BetaContentBlock;
  const cite = (url: string, title: string | null) =>
    ({
      type: "web_search_result_location",
      url,
      title,
      cited_text: "",
      encrypted_index: "",
    }) as Anthropic.Beta.BetaTextCitation;

  it("joins text, breaking paragraphs around tool calls, and collects cited pages once", () => {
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

  it("counts a linked page as a source only if a search returned it", () => {
    const reply = extractReply([
      search,
      results(
        ["https://tn811.example/rules", "Tennessee 811 rules"],
        ["https://other.example", "x"],
      ),
      text(
        "Give [3 working days](https://tn811.example/rules) notice. See also [this](https://made-up.example).",
      ),
    ]);
    expect(reply.sources).toEqual([
      { url: "https://tn811.example/rules", title: "Tennessee 811 rules" },
    ]);
  });

  it("runs text on across a fallback block", () => {
    const fallback = { type: "fallback" } as unknown as Anthropic.Beta.BetaContentBlock;
    expect(extractReply([text("Half "), fallback, text("and half.")]).text).toBe("Half and half.");
  });
});
