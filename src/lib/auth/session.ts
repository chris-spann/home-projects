// Auth CONTRACT. Signatures are fixed; implementation is owned by the auth/infra work.
import "server-only";
import type { User } from "@/lib/types";

/** The signed-in user, or null. */
export async function getCurrentUser(): Promise<User | null> {
  // Placeholder so the app runs before auth exists.
  return { id: "00000000-0000-0000-0000-000000000000", email: "dev@local", name: "Dev" };
}

/** The signed-in user; redirects to /login if there is none. Use in pages and server actions. */
export async function requireUser(): Promise<User> {
  const user = await getCurrentUser();
  if (!user) throw new Error("Not signed in");
  return user;
}
