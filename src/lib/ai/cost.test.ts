import { describe, expect, it } from "vitest";
import { estimateCostMicros, formatMicros } from "./cost";

describe("estimateCostMicros", () => {
  it("prices tokens, cache use and searches", () => {
    // The live test's first answer: 8 in, 2,168 out, 17,432 cache writes, 31,069 cache reads,
    // 2 searches ≈ $0.16.
    const micros = estimateCostMicros({
      model: "claude-opus-5-5",
      inputTokens: 8,
      outputTokens: 2168,
      cacheWriteTokens: 17432,
      cacheReadTokens: 31069,
      webSearches: 2,
    });
    expect(micros).toBe(32 + 43_360 + 87_160 + 6_214 + 20_000);
    expect(formatMicros(micros)).toBe("$0.16");
  });

  it("uses the main model's prices for an unknown model", () => {
    const usage = {
      inputTokens: 1_000_000,
      outputTokens: 0,
      cacheWriteTokens: 0,
      cacheReadTokens: 0,
      webSearches: 0,
    };
    expect(estimateCostMicros({ ...usage, model: "claude-something-new" })).toBe(4_000_000);
    expect(estimateCostMicros({ ...usage, model: "claude-sonnet-5-5" })).toBe(2_000_000);
  });

  it("formats slivers", () => {
    expect(formatMicros(0)).toBe("$0.00");
    expect(formatMicros(1_200)).toBe("<$0.01");
    expect(formatMicros(1_234_567)).toBe("$1.23");
  });
});
