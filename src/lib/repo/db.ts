// Database access for the repo: injectable connection, retrying transactions, and helpers.
// Deliberately does NOT import "server-only" (or ../db/client statically) so scripts/seed.ts can
// run under plain Node after injecting its own connection with setDbForTests().
import type { Db } from "@/lib/db/client";
import { scopedLogger } from "@/lib/logger";

const log = scopedLogger("repo");

let override: Db | null = null;

/**
 * Point the repo at a specific database (tests: `await createPgliteDb()`; the seed script: its
 * own PGlite). Pass null to go back to the app's shared getDb() connection.
 */
export function setDbForTests(db: Db | null): void {
  override = db;
}

export async function getRepoDb(): Promise<Db> {
  if (override) return override;
  const { getDb } = await import("@/lib/db/client");
  return getDb();
}

const MAX_ATTEMPTS = 3;

/**
 * Runs `fn` in a transaction, retrying a couple of times on optimistic-concurrency conflicts
 * (Aurora DSQL reports these as SQLSTATE 40001 / OC000 / OC001) and on issue-key collisions
 * from concurrent creates. Keep transactions small: DSQL caps rows modified per transaction.
 */
export async function inTransaction<T>(fn: (tx: Db) => Promise<T>): Promise<T> {
  const db = await getRepoDb();
  for (let attempt = 1; ; attempt++) {
    try {
      return await db.transaction((tx) => fn(tx as unknown as Db));
    } catch (err) {
      if (attempt < MAX_ATTEMPTS && isRetryable(err)) {
        log.warn(`transaction conflict, retrying (attempt ${attempt + 1})`, describeDbError(err));
        continue;
      }
      throw err;
    }
  }
}

type PgErrorLike = { code?: string; constraint?: string; message?: string };

/** The underlying driver error (drizzle wraps it as DrizzleQueryError.cause). */
export function pgError(err: unknown): PgErrorLike | null {
  for (let e: unknown = err, depth = 0; e && depth < 4; depth++) {
    if (typeof e === "object" && "code" in e && typeof (e as PgErrorLike).code === "string") {
      return e as PgErrorLike;
    }
    e = (e as { cause?: unknown }).cause;
  }
  return null;
}

function describeDbError(err: unknown) {
  const pg = pgError(err);
  return pg ? { code: pg.code, constraint: pg.constraint, message: pg.message } : String(err);
}

function isRetryable(err: unknown): boolean {
  const pg = pgError(err);
  if (!pg) return false;
  if (pg.code === "40001") return true;
  if (pg.message && /OC00[01]/.test(pg.message)) return true;
  return isUniqueViolation(err, "issues_key_idx");
}

export function isUniqueViolation(err: unknown, constraint?: string): boolean {
  const pg = pgError(err);
  if (!pg || pg.code !== "23505") return false;
  if (!constraint) return true;
  return pg.constraint === constraint || (pg.message?.includes(constraint) ?? false);
}

let lastTs = 0;
/**
 * Strictly increasing timestamps within this process. Activity rows written in one
 * transaction would otherwise share now() and have no stable newest-first order.
 */
export function nextTimestamp(): Date {
  const now = Date.now();
  lastTs = now > lastTs ? now : lastTs + 1;
  return new Date(lastTs);
}

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
/** Ids are uuid columns; checking first turns junk ids into "not found" instead of SQL errors. */
export function isUuid(value: unknown): value is string {
  return typeof value === "string" && UUID_RE.test(value);
}
