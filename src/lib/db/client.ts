import "server-only";
import path from "node:path";
import type { PgDatabase, PgQueryResultHKT } from "drizzle-orm/pg-core";
import * as schema from "./schema";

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
    const dir = process.env.PGLITE_DIR ?? path.join(process.cwd(), "data", "pglite");
    return createPgliteDb(dir);
  })();
  return globalThis.__homeProjectsDb;
}

/** dataDir undefined = in-memory (tests). */
export async function createPgliteDb(dataDir?: string): Promise<Db> {
  const { PGlite } = await import("@electric-sql/pglite");
  const { drizzle } = await import("drizzle-orm/pglite");
  const { migrate } = await import("drizzle-orm/pglite/migrator");
  const client = new PGlite(dataDir);
  const db = drizzle(client, { schema });
  await migrate(db, { migrationsFolder: path.join(process.cwd(), "drizzle") });
  return db as unknown as Db;
}
