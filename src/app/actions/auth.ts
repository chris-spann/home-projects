"use server";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { getDb } from "@/lib/db/client";
import { burnPasswordCheck, verifyPassword } from "@/lib/auth/password";
import { loginLimiters } from "@/lib/auth/rate-limit";
import { endSession, startSession } from "@/lib/auth/session";
import { safeNextPath } from "@/lib/auth/tokens";
import { findUserByEmail, normalizeEmail } from "@/lib/auth/users";
import type { ActionResult } from "./result";

const GENERIC_ERROR = "Wrong email or password";

async function clientIp(): Promise<string> {
  const h = await headers();
  // CloudFront → Lambda: the first X-Forwarded-For entry is the viewer's address.
  return h.get("x-forwarded-for")?.split(",")[0]?.trim() || h.get("x-real-ip") || "unknown";
}

function lockedMessage(ms: number) {
  const minutes = Math.max(1, Math.ceil(ms / 60_000));
  return `Too many failed attempts. Try again in ${minutes} minute${minutes === 1 ? "" : "s"}.`;
}

/**
 * Form fields: email, password, next (optional relative path).
 * On success redirects to `next` (or /); on failure returns an error for the form.
 */
export async function signInAction(formData: FormData): Promise<ActionResult> {
  const email = normalizeEmail(String(formData.get("email") ?? ""));
  const password = String(formData.get("password") ?? "");
  const next = safeNextPath(String(formData.get("next") ?? ""));
  if (!email || !password) return { ok: false, error: "Enter your email and password" };
  if (email.length > 254 || password.length > 1024) return { ok: false, error: GENERIC_ERROR };

  const limiters = loginLimiters();
  const ipKey = await clientIp();
  const wait = Math.max(limiters.email.retryAfterMs(email), limiters.ip.retryAfterMs(ipKey));
  if (wait > 0) return { ok: false, error: lockedMessage(wait) };

  const db = await getDb();
  const user = await findUserByEmail(db, email);
  const ok = user
    ? await verifyPassword(password, user.passwordHash)
    : await burnPasswordCheck(password);

  if (!user || !ok) {
    limiters.email.recordFailure(email);
    limiters.ip.recordFailure(ipKey);
    return { ok: false, error: GENERIC_ERROR };
  }

  limiters.email.reset(email);
  await startSession(user.id);
  redirect(next);
}

export async function signOutAction(): Promise<void> {
  await endSession();
  redirect("/login");
}
