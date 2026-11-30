// Server component for the header: the signed-in user's name and a sign-out button.
// Renders nothing when signed out (e.g. on /login).
import Link from "next/link";
import { signOutAction } from "@/app/actions/auth";
import { getCurrentUser } from "@/lib/auth/session";

export default async function UserMenu() {
  const user = await getCurrentUser();
  if (!user) return null;
  const initial = user.name.trim().charAt(0).toUpperCase() || "?";

  return (
    <div className="flex items-center gap-2 text-sm">
      <Link
        href="/account"
        title={`${user.email} · account settings`}
        className="flex items-center gap-2 rounded-lg hover:text-[var(--accent)]"
      >
        <span
          aria-hidden="true"
          className="flex h-7 w-7 items-center justify-center rounded-full bg-[var(--accent-soft)] text-xs font-semibold text-[var(--accent)]"
        >
          {initial}
        </span>
        <span className="hidden sm:inline">{user.name}</span>
        <span className="sr-only sm:hidden">Account</span>
      </Link>
      <form action={signOutAction}>
        <button
          type="submit"
          className="rounded-lg border border-[var(--border)] px-2.5 py-1 text-xs text-[var(--muted)] hover:bg-[var(--bg)] hover:text-[var(--ink)]"
        >
          Sign out
        </button>
      </form>
    </div>
  );
}
