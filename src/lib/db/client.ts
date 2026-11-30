import "server-only";
import type { PgDatabase, PgQueryResultHKT } from "drizzle-orm/pg-core";
import type * as schema from "./schema";

export type Db = PgDatabase<PgQueryResultHKT, typeof schema>;

declare global {
  var __homeProjectsDb: Promise<Db> | undefined;
}

/**
 * Local dev: PGlite (in-process Postgres) persisted under ./data/pglite, migrated on first use.
 * AWS: DB_DRIVER=dsql — see ./dsql.ts (owned by the infra work).
 * Cached on globalThis so dev hot reloads reuse one connection.
 */
export function getDb(): Promise<Db> {
  globalThis.__homeProjectsDb ??= (async () => {
    if (process.env.DB_DRIVER === "dsql") {
      const { createDsqlDb } = await import("./dsql");
      return createDsqlDb();
    }
    const { createPgliteDb, DEFAULT_PGLITE_DIR } = await import("./pglite");
    return createPgliteDb(DEFAULT_PGLITE_DIR());
  })();
  return globalThis.__homeProjectsDb;
}

export { createPgliteDb } from "./pglite";
