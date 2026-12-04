// What an "Ask Claude" answer cost, estimated from its token counts. Prices are Anthropic's list
// prices in US dollars per million tokens (5-minute cache writes cost 1.25x input), plus $10 per
// 1,000 web searches. An answer a fallback model finished is priced at that model's rates when
// known, else at the main model's.
import type { ReplyUsage } from "./claude";

interface Price {
  input: number;
  output: number;
  cacheRead: number;
}

const PRICES: Record<string, Price> = {
  "claude-opus-5-5": { input: 4, output: 20, cacheRead: 0.2 },
  "claude-opus-5": { input: 5, output: 25, cacheRead: 0.5 },
  "claude-opus-4-8": { input: 5, output: 25, cacheRead: 0.5 },
  "claude-sonnet-5-5": { input: 2, output: 10, cacheRead: 0.1 },
  "claude-sonnet-5": { input: 2, output: 10, cacheRead: 0.2 },
};
const DEFAULT_PRICE = PRICES["claude-opus-5-5"];
const SEARCH_MICROS = 10_000; // $0.01 each

/** Estimated cost in millionths of a dollar. */
export function estimateCostMicros(u: ReplyUsage): number {
  const p = PRICES[u.model] ?? DEFAULT_PRICE;
  // $/M tokens × tokens = micro-dollars.
  const tokens =
    u.inputTokens * p.input +
    u.cacheWriteTokens * p.input * 1.25 +
    u.cacheReadTokens * p.cacheRead +
    u.outputTokens * p.output;
  return Math.round(tokens + u.webSearches * SEARCH_MICROS);
}

/** "$0.16", or "<$0.01" for a sliver. */
export function formatMicros(micros: number): string {
  if (micros > 0 && micros < 5_000) return "<$0.01";
  return `$${(micros / 1_000_000).toFixed(2)}`;
}
