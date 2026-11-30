// Pure session-token helpers (no Next/DB imports) so they are unit-testable.
//
// Scheme: the cookie holds a random 32-byte token (base64url). The database only stores
// HMAC-SHA256(SESSION_SECRET, token) as sessions.id — a leaked sessions table can't be replayed,
// and rotating SESSION_SECRET signs everyone out. Without a secret (local dev) it's plain sha256.
import { createHash, createHmac, randomBytes } from "node:crypto";
import { DEV_COOKIE_NAME, SECURE_COOKIE_NAME } from "./cookie-names";

export { DEV_COOKIE_NAME, SECURE_COOKIE_NAME, SESSION_COOKIE_NAMES } from "./cookie-names";

export const SESSION_TTL_MS = 30 * 24 * 60 * 60 * 1000; // 30 days
/** Sliding refresh: extend the session once less than this much lifetime remains. */
export const SESSION_REFRESH_THRESHOLD_MS = 15 * 24 * 60 * 60 * 1000;

/** Secure cookies in production unless explicitly disabled (e.g. `next start` over plain http). */
export function secureCookiesEnabled(
  env: Record<string, string | undefined> = process.env,
): boolean {
  if (env.COOKIE_SECURE === "false") return false;
  if (env.COOKIE_SECURE === "true") return true;
  return env.NODE_ENV === "production";
}

export function sessionCookieName(secure = secureCookiesEnabled()): string {
  return secure ? SECURE_COOKIE_NAME : DEV_COOKIE_NAME;
}

const TOKEN_RE = /^[A-Za-z0-9_-]{43}$/; // 32 bytes base64url, no padding

export function generateSessionToken(): string {
  return randomBytes(32).toString("base64url");
}

export function isWellFormedToken(token: string | undefined | null): token is string {
  return typeof token === "string" && TOKEN_RE.test(token);
}

/** The value stored as sessions.id for a given cookie token. */
export function hashSessionToken(
  token: string,
  secret: string | undefined = process.env.SESSION_SECRET,
): string {
  if (secret) return createHmac("sha256", secret).update(token).digest("hex");
  return createHash("sha256").update(token).digest("hex");
}

export function sessionExpiry(now: Date = new Date()): Date {
  return new Date(now.getTime() + SESSION_TTL_MS);
}

export function shouldRefreshSession(expiresAt: Date, now: Date = new Date()): boolean {
  return expiresAt.getTime() - now.getTime() < SESSION_REFRESH_THRESHOLD_MS;
}

export interface SessionCookieOptions {
  httpOnly: true;
  secure: boolean;
  sameSite: "lax";
  path: "/";
  expires: Date;
}

export function sessionCookieOptions(
  expires: Date,
  secure = secureCookiesEnabled(),
): SessionCookieOptions {
  return { httpOnly: true, secure, sameSite: "lax", path: "/", expires };
}

/**
 * Only allow same-site relative redirect targets after login ("/issues/1?x=y"), never
 * "//evil.com", "/\\evil.com", "https://…" or anything with control characters.
 */
export function safeNextPath(next: string | null | undefined, fallback = "/"): string {
  if (!next || typeof next !== "string") return fallback;
  if (!next.startsWith("/") || next.startsWith("//") || next.startsWith("/\\")) return fallback;
  if (/[\u0000-\u001f\u007f\\]/.test(next)) return fallback;
  if (next === "/login" || next.startsWith("/login?") || next.startsWith("/login/"))
    return fallback;
  return next;
}
