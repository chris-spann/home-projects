import { describe, expect, it } from "vitest";
import { parseChatEvents } from "./events";

describe("parseChatEvents", () => {
  it("returns complete lines and keeps a partial one for the next chunk", () => {
    const first = parseChatEvents('{"type":"ping"}\n{"type":"text","text":"Hel');
    expect(first.events).toEqual([{ type: "ping" }]);
    const second = parseChatEvents(first.rest + 'lo"}\n\nnot json\n{"type":"status","text":"x"}\n');
    expect(second.events).toEqual([
      { type: "text", text: "Hello" },
      { type: "status", text: "x" },
    ]);
    expect(second.rest).toBe("");
  });
});
