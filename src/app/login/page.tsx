import type { Metadata } from "next";
import { redirect } from "next/navigation";
import HomeMark from "@/components/HomeMark";
import { getCurrentUser } from "@/lib/auth/session";
import { safeNextPath } from "@/lib/auth/tokens";
import LoginForm from "./LoginForm";

export const metadata: Metadata = { title: "Sign in · Home Projects" };

export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ next?: string | string[] }>;
}) {
  const { next: rawNext } = await searchParams;
  const next = safeNextPath(Array.isArray(rawNext) ? rawNext[0] : rawNext);
  if (await getCurrentUser()) redirect(next);

  return (
    <div className="flex min-h-[70vh] items-center justify-center">
      <div className="w-full max-w-sm">
        <div className="mb-6 flex flex-col items-center gap-3 text-center">
          <HomeMark size={44} />
          <div>
            <h1 className="text-xl font-semibold tracking-tight">Home Projects</h1>
            <p className="mt-1 text-sm text-[var(--muted)]">Sign in to your household</p>
          </div>
        </div>
        <div className="rounded-xl border border-[var(--border)] bg-[var(--surface)] p-6 shadow-sm">
          <LoginForm next={next} />
        </div>
      </div>
    </div>
  );
}
