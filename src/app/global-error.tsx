"use client";

import { useEffect } from "react";
import HomeMark from "@/components/HomeMark";
import "./globals.css";

export default function GlobalError({ error, retry }: { error: unknown; retry: () => void }) {
  useEffect(() => {
    console.error(error);
  }, [error]);

  const message = error instanceof Error && error.message ? error.message : null;

  return (
    <html lang="en">
      <body>
        <title>Home Projects hit a snag</title>
        <div className="flex min-h-screen items-center justify-center px-4 text-center">
          <div>
            <div className="mb-3 flex justify-center">
              <HomeMark size={48} />
            </div>
            <h1 className="mb-2 text-2xl font-semibold">Home Projects hit a snag</h1>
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
              {/* A plain anchor: the root layout (and its router) is what failed. */}
              {/* eslint-disable-next-line @next/next/no-html-link-for-pages */}
              <a
                href="/"
                className="rounded-lg border border-[var(--border)] px-4 py-2 hover:bg-[var(--bg)]"
              >
                Back to your projects
              </a>
            </div>
          </div>
        </div>
      </body>
    </html>
  );
}
