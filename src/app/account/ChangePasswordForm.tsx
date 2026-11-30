"use client";

import { useRef, useState, useTransition } from "react";
import { changePasswordAction } from "@/app/actions/auth";

export default function ChangePasswordForm() {
  const formRef = useRef<HTMLFormElement>(null);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState(false);
  const [pending, startTransition] = useTransition();

  return (
    <form
      ref={formRef}
      className="space-y-4"
      action={(formData) =>
        startTransition(async () => {
          setError(null);
          setDone(false);
          const res = await changePasswordAction(formData);
          if (res.ok) {
            formRef.current?.reset();
            setDone(true);
          } else setError(res.error);
        })
      }
    >
      {/* Hidden username helps password managers save the new password against the right login. */}
      <input type="text" name="username" autoComplete="username" hidden readOnly />
      <div>
        <label htmlFor="current">Current password</label>
        <input
          id="current"
          name="current"
          type="password"
          autoComplete="current-password"
          required
          className="mt-1 w-full"
        />
      </div>
      <div>
        <label htmlFor="password">New password</label>
        <input
          id="password"
          name="password"
          type="password"
          autoComplete="new-password"
          required
          minLength={8}
          className="mt-1 w-full"
        />
      </div>
      <div>
        <label htmlFor="confirm">Confirm new password</label>
        <input
          id="confirm"
          name="confirm"
          type="password"
          autoComplete="new-password"
          required
          minLength={8}
          className="mt-1 w-full"
        />
      </div>
      {error && <p className="text-sm text-[var(--danger)]">{error}</p>}
      {done && <p className="text-sm text-[var(--accent)]">Password changed.</p>}
      <button
        type="submit"
        disabled={pending}
        className="rounded-lg bg-[var(--accent)] px-4 py-2 text-white hover:opacity-90 disabled:opacity-50"
      >
        {pending ? "Saving…" : "Change password"}
      </button>
    </form>
  );
}
