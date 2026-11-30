// Session lifecycle against an in-memory PGlite, with next/headers' cookie store faked.
import { eq } from "drizzle-orm";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { createPgliteDb, type Db } from "@/lib/db/client";
import { sessions } from "@/lib/db/schema";

const jar = new Map<string, { value: string; options?: Record<string, unknown> }>();
const requestHeaders = new Headers();

vi.mock("next/headers", () => ({
  cookies: async () => ({
    get: (name: string) => (jar.has(name) ? { name, value: jar.get(name)!.value } : undefined),
    has: (name: string) => jar.has(name),
    set: (name: string, value: string, options?: Record<string, unknown>) => {
      if (value === "" && options?.maxAge === 0) jar.delete(name);
      else jar.set(name, { value, options });
    },
  }),
  headers: async () => requestHeaders,
}));

class RedirectError extends Error {
  constructor(public readonly url: string) {
    super(`NEXT_REDIRECT ${url}`);
  }
}
vi.mock("next/navigation", () => ({
  redirect: (url: string) => {
    throw new RedirectError(url);
  },
}));

let db: Db;
vi.mock("@/lib/db/client", async (importOriginal) => {
  const original = await importOriginal<typeof import("@/lib/db/client")>();
  return { ...original, getDb: async () => db };
});

const { endSession, getCurrentUser, requireUser, startSession } = await import("./session");
const { hashSessionToken, DEV_COOKIE_NAME } = await import("./tokens");
const { insertUser } = await import("./users");

describe("sessions", () => {
  let userId: string;

  beforeEach(async () => {
    jar.clear();
    requestHeaders.delete("x-hp-pathname");
    db = await createPgliteDb();
    const user = await insertUser(db, { email: "Dev@Local", name: "Dev", passwordHash: "x" });
    userId = user.id;
  });

  it("signs in, resolves the user, and signs out", async () => {
    expect(await getCurrentUser()).toBeNull();

    await startSession(userId);
    const cookie = jar.get(DEV_COOKIE_NAME);
    expect(cookie?.options).toMatchObject({ httpOnly: true, sameSite: "lax", path: "/" });

    // The DB stores only the hash of the cookie token.
    const rows = await db.select().from(sessions);
    expect(rows).toHaveLength(1);
    expect(rows[0].id).toBe(hashSessionToken(cookie!.value));
    expect(rows[0].id).not.toBe(cookie!.value);

    expect(await getCurrentUser()).toEqual({ id: userId, email: "dev@local", name: "Dev" });

    await endSession();
    expect(jar.has(DEV_COOKIE_NAME)).toBe(false);
    expect(await db.select().from(sessions)).toHaveLength(0);
    expect(await getCurrentUser()).toBeNull();
  });

  it("rejects expired sessions and deletes them", async () => {
    await startSession(userId);
    await db.update(sessions).set({ expiresAt: new Date(Date.now() - 1000) });
    expect(await getCurrentUser()).toBeNull();
    expect(await db.select().from(sessions)).toHaveLength(0);
  });

  it("slides the expiry forward when it's getting close", async () => {
    await startSession(userId);
    const soon = new Date(Date.now() + 2 * 24 * 60 * 60 * 1000);
    await db.update(sessions).set({ expiresAt: soon });
    expect(await getCurrentUser()).not.toBeNull();
    const [row] = await db.select().from(sessions);
    expect(row.expiresAt.getTime()).toBeGreaterThan(Date.now() + 29 * 24 * 60 * 60 * 1000);
  });

  it("ignores forged or unknown tokens", async () => {
    jar.set(DEV_COOKIE_NAME, { value: "not-a-token" });
    expect(await getCurrentUser()).toBeNull();
    jar.set(DEV_COOKIE_NAME, { value: "A".repeat(43) });
    expect(await getCurrentUser()).toBeNull();
  });

  it("requireUser redirects to /login with the requested path", async () => {
    requestHeaders.set("x-hp-pathname", "/issues/123?tab=photos");
    await expect(requireUser()).rejects.toMatchObject({
      url: "/login?next=%2Fissues%2F123%3Ftab%3Dphotos",
    });
    await startSession(userId);
    await expect(requireUser()).resolves.toMatchObject({ id: userId });
  });

  it("keeps sessions per user independent", async () => {
    await startSession(userId);
    const other = await insertUser(db, { email: "b@b.b", name: "B", passwordHash: "x" });
    await db.insert(sessions).values({
      id: "other",
      userId: other.id,
      expiresAt: new Date(Date.now() + 1000),
    });
    await endSession();
    const left = await db.select().from(sessions).where(eq(sessions.userId, other.id));
    expect(left).toHaveLength(1);
  });
});
