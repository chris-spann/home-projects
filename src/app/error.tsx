"use client";

import { useEffect } from "react";
import Link from "next/link";
import HomeMark from "@/components/HomeMark";

export default function ErrorPage({ error, retry }: { error: unknown; retry: () => void }) {
  useEffect(() => {
    console.error(error);
  }, [error]);

  const message = error instanceof Error && error.message ? error.message : null;

  return (
    <div className="py-24 text-center">
      <div className="mb-3 flex justify-center">
        <HomeMark size={48} />
      </div>
      <h1 className="mb-2 text-2xl font-semibold">Something went wrong</h1>
      <p className="mx-auto mb-6 max-w-md text-[var(--muted)]">
        {message || "An unexpected error occurred."}
      </p>
      <div className="flex items-center justify-center gap-3">
        <button
          onClick={() => retry()}
          className="rounded-lg bg-[var(--accent)] px-4 py-2 text-white hover:opacity-90"
        >
          Try again
        </button>
        <Link
          href="/"
          className="rounded-lg border border-[var(--border)] px-4 py-2 hover:bg-[var(--bg)]"
        >
          Back to your projects
        </Link>
      </div>
    </div>
  );
}
