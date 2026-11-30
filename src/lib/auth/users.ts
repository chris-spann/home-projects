// Direct user queries for auth (kept here rather than in src/lib/repo so login works on its own
// and scripts can create users without the rest of the data layer).
import { eq } from "drizzle-orm";
import type { Db } from "@/lib/db/client";
import { sessions, users } from "@/lib/db/schema";
import type { User } from "@/lib/types";

export function normalizeEmail(email: string): string {
  return email.trim().toLowerCase();
}

const EMAIL_RE = /^[^\s@]+@[^\s@]+$/;
export function isPlausibleEmail(email: string): boolean {
  return EMAIL_RE.test(email) && email.length <= 254;
}

export async function findUserByEmail(
  db: Db,
  email: string,
): Promise<(User & { passwordHash: string }) | null> {
  const rows = await db
    .select({
      id: users.id,
      email: users.email,
      name: users.name,
      passwordHash: users.passwordHash,
    })
    .from(users)
    .where(eq(users.email, normalizeEmail(email)))
    .limit(1);
  return rows[0] ?? null;
}

export async function insertUser(
  db: Db,
  input: { email: string; name: string; passwordHash: string },
): Promise<User> {
  const [row] = await db
    .insert(users)
    .values({
      email: normalizeEmail(input.email),
      name: input.name.trim(),
      passwordHash: input.passwordHash,
    })
    .returning({ id: users.id, email: users.email, name: users.name });
  return row;
}

/** Change a password and sign that user out everywhere. */
export async function updateUserPassword(
  db: Db,
  userId: string,
  passwordHash: string,
): Promise<void> {
  // Separate statements (not one transaction): DSQL caps rows per transaction, and either
  // step is safe on its own.
  await db.update(users).set({ passwordHash }).where(eq(users.id, userId));
  await db.delete(sessions).where(eq(sessions.userId, userId));
}
