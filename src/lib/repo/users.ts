import { eq } from "drizzle-orm";
import * as t from "@/lib/db/schema";
import type { User } from "@/lib/types";
import { getRepoDb, isUniqueViolation, nextTimestamp } from "./db";
import { ValidationError } from "./errors";

/** Emails are stored and matched lower-cased and trimmed. */
export const normalizeEmail = (email: string) => email.trim().toLowerCase();

export async function listUsers(): Promise<User[]> {
  const db = await getRepoDb();
  const rows = await db
    .select({ id: t.users.id, email: t.users.email, name: t.users.name })
    .from(t.users);
  return rows.sort((a, b) => a.name.localeCompare(b.name, undefined, { sensitivity: "base" }));
}

export async function getUserByEmail(
  email: string,
): Promise<(User & { passwordHash: string }) | null> {
  const db = await getRepoDb();
  const [row] = await db
    .select({
      id: t.users.id,
      email: t.users.email,
      name: t.users.name,
      passwordHash: t.users.passwordHash,
    })
    .from(t.users)
    .where(eq(t.users.email, normalizeEmail(email)));
  return row ?? null;
}

export async function createUser(input: {
  email: string;
  name: string;
  passwordHash: string;
}): Promise<User> {
  const email = normalizeEmail(input.email);
  const name = input.name.trim();
  if (!email.includes("@")) throw new ValidationError("A valid email is required");
  if (!name) throw new ValidationError("Name is required");
  if (!input.passwordHash) throw new ValidationError("Password hash is required");
  const db = await getRepoDb();
  const user: User = { id: crypto.randomUUID(), email, name };
  try {
    await db
      .insert(t.users)
      .values({ ...user, passwordHash: input.passwordHash, createdAt: nextTimestamp() });
  } catch (err) {
    if (isUniqueViolation(err)) throw new ValidationError("A user with that email already exists");
    throw err;
  }
  return user;
}
