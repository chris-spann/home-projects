"use server";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { getDb } from "@/lib/db/client";
import {
  burnPasswordCheck,
  hashPassword,
  passwordProblem,
  verifyPassword,
} from "@/lib/auth/password";
import { loginLimiters } from "@/lib/auth/rate-limit";
import { endSession, requireUser, startSession } from "@/lib/auth/session";
import { safeNextPath } from "@/lib/auth/tokens";
import { findUserByEmail, normalizeEmail, updateUserPassword } from "@/lib/auth/users";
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

/**
 * Form fields: current, password, confirm. Changes the signed-in user's password, signs them out
 * on every other device, and keeps this browser signed in.
 */
export async function changePasswordAction(formData: FormData): Promise<ActionResult> {
  const me = await requireUser();
  const current = String(formData.get("current") ?? "");
  const password = String(formData.get("password") ?? "");
  const confirm = String(formData.get("confirm") ?? "");
  if (!current || !password) return { ok: false, error: "Fill in all three fields" };
  if (password !== confirm) return { ok: false, error: "The new passwords don't match" };
  if (password === current) return { ok: false, error: "Pick a password you haven't been using" };
  const problem = passwordProblem(password);
  if (problem) return { ok: false, error: problem };

  // Same lockout as sign-in, so this can't be used to guess the current password.
  const limiters = loginLimiters();
  const wait = limiters.email.retryAfterMs(me.email);
  if (wait > 0) return { ok: false, error: lockedMessage(wait) };

  const db = await getDb();
  const user = await findUserByEmail(db, me.email);
  if (!user || !(await verifyPassword(current, user.passwordHash))) {
    limiters.email.recordFailure(me.email);
    return { ok: false, error: "Your current password isn't right" };
  }
  limiters.email.reset(me.email);
  await updateUserPassword(db, user.id, await hashPassword(password));
  await startSession(user.id);
  return { ok: true, data: undefined };
}
