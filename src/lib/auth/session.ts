// Auth CONTRACT: getCurrentUser / requireUser signatures are fixed.
//
// Sessions: the httpOnly cookie carries a random token; sessions.id stores its HMAC (see
// ./tokens.ts). Sessions last 30 days and slide: once less than 15 days remain, the next request
// pushes expiry out again. Server components can't set cookies, so there only the DB row is
// extended; the cookie itself is refreshed on the next server action / route handler (and the
// cookie is also re-issued at every sign-in).
import "server-only";
import { and, eq, lt } from "drizzle-orm";
import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import { cache } from "react";
import { getDb } from "@/lib/db/client";
import { sessions, users } from "@/lib/db/schema";
import type { User } from "@/lib/types";
import { PATH_HEADER } from "./constants";
import {
  SECURE_COOKIE_NAME,
  SESSION_COOKIE_NAMES,
  generateSessionToken,
  hashSessionToken,
  isWellFormedToken,
  safeNextPath,
  sessionCookieName,
  sessionCookieOptions,
  sessionExpiry,
  shouldRefreshSession,
} from "./tokens";

async function readToken(): Promise<string | null> {
  const store = await cookies();
  for (const name of SESSION_COOKIE_NAMES) {
    const value = store.get(name)?.value;
    if (isWellFormedToken(value)) return value;
  }
  return null;
}

/** Try to (re)write the session cookie; silently skipped where Next forbids it (RSC render). */
async function trySetSessionCookie(token: string, expires: Date): Promise<void> {
  try {
    const store = await cookies();
    store.set(sessionCookieName(), token, sessionCookieOptions(expires));
  } catch {
    // Server components can't set cookies. The DB expiry already moved; fine.
  }
}

const loadUser = cache(async (): Promise<User | null> => {
  const token = await readToken();
  if (!token) return null;
  const id = hashSessionToken(token);
  const db = await getDb();
  const rows = await db
    .select({
      expiresAt: sessions.expiresAt,
      id: users.id,
      email: users.email,
      name: users.name,
    })
    .from(sessions)
    .innerJoin(users, eq(users.id, sessions.userId))
    .where(eq(sessions.id, id))
    .limit(1);
  const row = rows[0];
  if (!row) return null;

  const now = new Date();
  if (row.expiresAt.getTime() <= now.getTime()) {
    await db
      .delete(sessions)
      .where(eq(sessions.id, id))
      .catch(() => {});
    return null;
  }

  if (shouldRefreshSession(row.expiresAt, now)) {
    const expires = sessionExpiry(now);
    try {
      // DSQL uses optimistic concurrency: two parallel requests refreshing the same row can
      // conflict. A lost refresh is harmless, so swallow errors.
      await db.update(sessions).set({ expiresAt: expires }).where(eq(sessions.id, id));
      await trySetSessionCookie(token, expires);
    } catch {
      // ignore
    }
  }
  return { id: row.id, email: row.email, name: row.name };
});

/** The signed-in user, or null. */
export async function getCurrentUser(): Promise<User | null> {
  return loadUser();
}

/** The signed-in user; redirects to /login if there is none. Use in pages and server actions. */
export async function requireUser(): Promise<User> {
  const user = await getCurrentUser();
  if (!user) {
    // proxy.ts forwards the requested path in a header (server components can't see the URL).
    const h = await headers();
    const next = safeNextPath(h.get(PATH_HEADER), "");
    redirect(next ? `/login?next=${encodeURIComponent(next)}` : "/login");
  }
  return user;
}

/** Create a session row for the user and set the cookie. Call from a server action. */
export async function startSession(userId: string): Promise<void> {
  const token = generateSessionToken();
  const expires = sessionExpiry();
  const db = await getDb();
  await db.insert(sessions).values({ id: hashSessionToken(token), userId, expiresAt: expires });
  const store = await cookies();
  store.set(sessionCookieName(), token, sessionCookieOptions(expires));

  // Opportunistic cleanup of this user's expired sessions (keeps the table tiny without a cron).
  await db
    .delete(sessions)
    .where(and(eq(sessions.userId, userId), lt(sessions.expiresAt, new Date())))
    .catch(() => {});
}

/** Delete the current session row (if any) and clear the cookie. */
export async function endSession(): Promise<void> {
  const token = await readToken();
  if (token) {
    const db = await getDb();
    await db.delete(sessions).where(eq(sessions.id, hashSessionToken(token)));
  }
  const store = await cookies();
  for (const name of SESSION_COOKIE_NAMES) {
    if (!store.has(name)) continue;
    // Overwrite with an expired cookie carrying the same attributes: browsers ignore a
    // `__Host-` Set-Cookie that isn't Secure, so a bare delete() could fail to clear it.
    // (Note: Next drops Set-Cookie from a server action posted to a fully static page; the
    // sign-out form lives in the layout's UserMenu, which makes pages dynamic.)
    const secure = name === SECURE_COOKIE_NAME;
    store.set(name, "", { ...sessionCookieOptions(new Date(0), secure), maxAge: 0 });
  }
}
