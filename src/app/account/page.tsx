import type { Metadata } from "next";
import { requireUser } from "@/lib/auth/session";
import { MIN_PASSWORD_LENGTH } from "@/lib/auth/password";
import ChangePasswordForm from "./ChangePasswordForm";

export const metadata: Metadata = { title: "Account · Home Projects" };
export const dynamic = "force-dynamic";

export default async function AccountPage() {
  const user = await requireUser();
  return (
    <div className="mx-auto max-w-md space-y-6">
      <div>
        <h1 className="text-xl font-semibold">Your account</h1>
        <p className="mt-1 text-sm text-[var(--muted)]">
          {user.name} · {user.email}
        </p>
      </div>
      <section className="space-y-4 rounded-xl border border-[var(--border)] bg-[var(--surface)] p-5">
        <div>
          <h2 className="font-semibold">Change password</h2>
          <p className="mt-1 text-sm text-[var(--muted)]">
            At least {MIN_PASSWORD_LENGTH} characters. Changing it signs you out on your other
            devices.
          </p>
        </div>
        <ChangePasswordForm />
      </section>
    </div>
  );
}
