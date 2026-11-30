// Basic login throttling: count recent failures per key (email, client IP) in memory.
//
// LIMITATION: this state lives in one Node process. On AWS Lambda every warm instance has its
// own copy and it's lost on cold start, so an attacker spreading requests across instances gets
// more attempts than the limit. For a 2–4 person household app that's an acceptable speed bump
// on top of bcrypt's cost; a durable limiter would need a DB table (count failure rows per
// email) or a WAF rate-based rule in front of CloudFront.

export interface RateLimitOptions {
  /** Failures allowed inside the window before the key is locked out. */
  maxFailures: number;
  windowMs: number;
  /** Cap on tracked keys so a flood of random emails can't grow memory without bound. */
  maxKeys?: number;
}

export class FailureRateLimiter {
  private failures = new Map<string, number[]>();

  constructor(
    private readonly opts: RateLimitOptions,
    private readonly now: () => number = Date.now,
  ) {}

  private recent(key: string): number[] {
    const cutoff = this.now() - this.opts.windowMs;
    const list = (this.failures.get(key) ?? []).filter((t) => t > cutoff);
    if (list.length) this.failures.set(key, list);
    else this.failures.delete(key);
    return list;
  }

  /** Milliseconds until the key may try again, or 0 if it isn't locked out. */
  retryAfterMs(key: string): number {
    const list = this.recent(key);
    if (list.length < this.opts.maxFailures) return 0;
    const oldestRelevant = list[list.length - this.opts.maxFailures];
    return Math.max(0, oldestRelevant + this.opts.windowMs - this.now());
  }

  recordFailure(key: string): void {
    const list = this.recent(key);
    list.push(this.now());
    this.failures.set(key, list);
    const maxKeys = this.opts.maxKeys ?? 10_000;
    if (this.failures.size > maxKeys) {
      // Map preserves insertion order: drop the oldest-inserted key.
      const first = this.failures.keys().next().value;
      if (first !== undefined) this.failures.delete(first);
    }
  }

  reset(key: string): void {
    this.failures.delete(key);
  }
}

const WINDOW_MS = 15 * 60 * 1000;

declare global {
  var __homeProjectsLoginLimiters:
    { email: FailureRateLimiter; ip: FailureRateLimiter } | undefined;
}

/** Process-wide limiters (on globalThis so dev hot reloads keep the counts). */
export function loginLimiters() {
  globalThis.__homeProjectsLoginLimiters ??= {
    email: new FailureRateLimiter({ maxFailures: 5, windowMs: WINDOW_MS }),
    ip: new FailureRateLimiter({ maxFailures: 20, windowMs: WINDOW_MS }),
  };
  return globalThis.__homeProjectsLoginLimiters;
}
