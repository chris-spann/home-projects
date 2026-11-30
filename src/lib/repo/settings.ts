// Per-user key/value settings. Update-then-insert rather than ON CONFLICT so it behaves the same
// on PGlite and Aurora DSQL.
import { and, eq } from "drizzle-orm";
import { userSettings } from "@/lib/db/schema";
import { getRepoDb, inTransaction } from "./db";

export async function getUserSetting(userId: string, key: string): Promise<string | null> {
  const db = await getRepoDb();
  const rows = await db
    .select({ value: userSettings.value })
    .from(userSettings)
    .where(and(eq(userSettings.userId, userId), eq(userSettings.key, key)))
    .limit(1);
  return rows[0]?.value ?? null;
}

export async function setUserSetting(userId: string, key: string, value: string): Promise<void> {
  await inTransaction(async (tx) => {
    const updated = await tx
      .update(userSettings)
      .set({ value, updatedAt: new Date() })
      .where(and(eq(userSettings.userId, userId), eq(userSettings.key, key)))
      .returning({ key: userSettings.key });
    if (updated.length === 0) await tx.insert(userSettings).values({ userId, key, value });
  });
}
