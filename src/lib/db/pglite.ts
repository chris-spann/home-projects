// No "server-only" here so scripts (seed, create-user) can use it under plain Node.
import fs from "node:fs";
import path from "node:path";
import type { Db } from "./client";
import * as schema from "./schema";

export const DEFAULT_PGLITE_DIR = () =>
  process.env.PGLITE_DIR ?? path.join(process.cwd(), "data", "pglite");

/** dataDir undefined = in-memory (tests). Creates the directory and applies migrations. */
export async function createPgliteDb(dataDir?: string): Promise<Db> {
  const { PGlite } = await import("@electric-sql/pglite");
  const { drizzle } = await import("drizzle-orm/pglite");
  const { migrate } = await import("drizzle-orm/pglite/migrator");
  if (dataDir) fs.mkdirSync(dataDir, { recursive: true });
  const db = drizzle(new PGlite(dataDir), { schema });
  await migrate(db, { migrationsFolder: path.join(process.cwd(), "drizzle") });
  return db as unknown as Db;
}
