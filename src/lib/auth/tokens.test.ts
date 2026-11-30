import { createHash } from "node:crypto";
import { describe, expect, it } from "vitest";
import {
  DEV_COOKIE_NAME,
  SECURE_COOKIE_NAME,
  SESSION_TTL_MS,
  generateSessionToken,
  hashSessionToken,
  isWellFormedToken,
  safeNextPath,
  secureCookiesEnabled,
  sessionCookieName,
  sessionCookieOptions,
  sessionExpiry,
  shouldRefreshSession,
} from "./tokens";

describe("session tokens", () => {
  it("generates 32 random bytes as base64url", () => {
    const a = generateSessionToken();
    const b = generateSessionToken();
    expect(a).not.toBe(b);
    expect(Buffer.from(a, "base64url")).toHaveLength(32);
    expect(isWellFormedToken(a)).toBe(true);
  });

  it("rejects malformed cookie values before touching the DB", () => {
    expect(isWellFormedToken(undefined)).toBe(false);
    expect(isWellFormedToken("")).toBe(false);
    expect(isWellFormedToken("short")).toBe(false);
    expect(isWellFormedToken("a".repeat(42) + "!")).toBe(false);
    expect(isWellFormedToken("a".repeat(44))).toBe(false);
  });

  it("hashes to plain sha256 without a secret", () => {
    const token = generateSessionToken();
    expect(hashSessionToken(token, "")).toBe(createHash("sha256").update(token).digest("hex"));
  });

  it("HMACs with the secret: deterministic, secret-dependent, never the raw token", () => {
    const token = generateSessionToken();
    const h1 = hashSessionToken(token, "secret-one");
    expect(h1).toMatch(/^[0-9a-f]{64}$/);
    expect(hashSessionToken(token, "secret-one")).toBe(h1);
    expect(hashSessionToken(token, "secret-two")).not.toBe(h1);
    expect(hashSessionToken(token, "")).not.toBe(h1);
    expect(h1).not.toContain(token);
  });
});

describe("expiry and sliding refresh", () => {
  const now = new Date("2026-11-30T12:00:00Z");

  it("expires 30 days out", () => {
    expect(sessionExpiry(now).getTime() - now.getTime()).toBe(SESSION_TTL_MS);
  });

  it("refreshes only once less than half the lifetime remains", () => {
    const day = 24 * 60 * 60 * 1000;
    expect(shouldRefreshSession(new Date(now.getTime() + 29 * day), now)).toBe(false);
    expect(shouldRefreshSession(new Date(now.getTime() + 16 * day), now)).toBe(false);
    expect(shouldRefreshSession(new Date(now.getTime() + 14 * day), now)).toBe(true);
  });
});

describe("cookie options", () => {
  it("is Secure with the __Host- name in production", () => {
    expect(secureCookiesEnabled({ NODE_ENV: "production" })).toBe(true);
    expect(sessionCookieName(true)).toBe(SECURE_COOKIE_NAME);
    expect(SECURE_COOKIE_NAME.startsWith("__Host-")).toBe(true);
  });

  it("is not Secure in development (http://localhost)", () => {
    expect(secureCookiesEnabled({ NODE_ENV: "development" })).toBe(false);
    expect(sessionCookieName(false)).toBe(DEV_COOKIE_NAME);
  });

  it("COOKIE_SECURE overrides NODE_ENV", () => {
    expect(secureCookiesEnabled({ NODE_ENV: "production", COOKIE_SECURE: "false" })).toBe(false);
    expect(secureCookiesEnabled({ NODE_ENV: "development", COOKIE_SECURE: "true" })).toBe(true);
  });

  it("is httpOnly, SameSite=Lax, Path=/ with the given expiry", () => {
    const expires = new Date("2027-01-01T00:00:00Z");
    expect(sessionCookieOptions(expires, true)).toEqual({
      httpOnly: true,
      secure: true,
      sameSite: "lax",
      path: "/",
      expires,
    });
  });
});

describe("safeNextPath", () => {
  it.each([
    ["/issues/abc", "/issues/abc"],
    ["/?status=todo&room=1", "/?status=todo&room=1"],
    ["/graph#x", "/graph#x"],
  ])("keeps relative path %s", (input, expected) => {
    expect(safeNextPath(input)).toBe(expected);
  });

  it.each([
    [null],
    [undefined],
    [""],
    ["https://evil.example"],
    ["//evil.example/path"],
    ["/\\evil.example"],
    ["javascript:alert(1)"],
    ["/foo\nSet-Cookie: x"],
    ["/login"],
    ["/login?next=/x"],
  ])("falls back for %s", (input) => {
    expect(safeNextPath(input)).toBe("/");
  });
});
