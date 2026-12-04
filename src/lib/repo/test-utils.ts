// Test helpers: one in-memory PGlite per test file, wiped between tests.
import { sql } from "drizzle-orm";
import { createPgliteDb, type Db } from "@/lib/db/client";
import { setDbForTests } from "./db";

const TABLES = [
  "activity",
  "notes",
  "chat_messages",
  "ai_usage",
  "household_settings",
  "vendor_reviews",
  "vendor_notes",
  "attachments",
  "quotes",
  "issue_links",
  "issues",
  "vendors",
  "rooms",
  "sessions",
  "users",
  "user_settings",
];

export async function setupTestDb(): Promise<Db> {
  const db = await createPgliteDb();
  setDbForTests(db);
  return db;
}

export async function resetTestDb(db: Db): Promise<void> {
  for (const table of TABLES) await db.execute(sql.raw(`DELETE FROM ${table}`));
}
