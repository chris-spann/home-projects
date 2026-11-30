import { describe, expect, it } from "vitest";
import { FailureRateLimiter } from "./rate-limit";

describe("FailureRateLimiter", () => {
  function setup() {
    let t = 1_000_000;
    const limiter = new FailureRateLimiter({ maxFailures: 3, windowMs: 60_000 }, () => t);
    return { limiter, advance: (ms: number) => (t += ms) };
  }

  it("locks a key after maxFailures inside the window", () => {
    const { limiter } = setup();
    limiter.recordFailure("a");
    limiter.recordFailure("a");
    expect(limiter.retryAfterMs("a")).toBe(0);
    limiter.recordFailure("a");
    expect(limiter.retryAfterMs("a")).toBe(60_000);
    expect(limiter.retryAfterMs("b")).toBe(0);
  });

  it("unlocks once old failures slide out of the window", () => {
    const { limiter, advance } = setup();
    limiter.recordFailure("a");
    advance(30_000);
    limiter.recordFailure("a");
    limiter.recordFailure("a");
    expect(limiter.retryAfterMs("a")).toBe(30_000);
    advance(30_001);
    expect(limiter.retryAfterMs("a")).toBe(0);
  });

  it("reset clears a key", () => {
    const { limiter } = setup();
    for (let i = 0; i < 3; i++) limiter.recordFailure("a");
    limiter.reset("a");
    expect(limiter.retryAfterMs("a")).toBe(0);
  });

  it("caps the number of tracked keys", () => {
    const limiter = new FailureRateLimiter({ maxFailures: 1, windowMs: 60_000, maxKeys: 2 });
    limiter.recordFailure("a");
    limiter.recordFailure("b");
    limiter.recordFailure("c");
    expect(limiter.retryAfterMs("a")).toBe(0); // evicted
    expect(limiter.retryAfterMs("c")).toBeGreaterThan(0);
  });
});
