"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { addLinkAction } from "@/app/actions/issues";
import { issueKey } from "@/lib/types";
import {
  LINK_DIRECTIONS,
  linkArgs,
  searchIssues,
  type LinkDirection,
  type PickableIssue,
} from "@/lib/issues-view/links";
import { StatusBadge, TypeGlyph } from "./bits";

/** Choose a direction, search for an issue, click it to link. Server errors (cycles) show inline. */
export default function AddLinkPicker({
  issueId,
  candidates,
  linked,
}: {
  issueId: string;
  candidates: PickableIssue[];
  /** Ids already linked in each direction, so they aren't offered again. */
  linked: Record<LinkDirection, string[]>;
}) {
  const router = useRouter();
  const [dir, setDir] = useState<LinkDirection>("blocked_by");
  const [q, setQ] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  const results = q.trim() ? searchIssues(candidates, q, [issueId, ...linked[dir]]) : [];

  function add(otherId: string) {
    setError(null);
    startTransition(async () => {
      const res = await addLinkAction(...linkArgs(issueId, otherId, dir));
      if (!res.ok) {
        setError(res.error);
        return;
      }
      setQ("");
      router.refresh();
    });
  }

  return (
    <div className="mt-4 rounded-lg border border-dashed border-[var(--border)] p-3">
      <div className="flex flex-wrap items-center gap-2">
        <select
          aria-label="Link type"
          value={dir}
          onChange={(e) => {
            setDir(e.target.value as LinkDirection);
            setError(null);
          }}
          className="text-sm"
        >
          {LINK_DIRECTIONS.map((d) => (
            <option key={d.value} value={d.value}>
              {d.label}
            </option>
          ))}
        </select>
        <input
          type="search"
          value={q}
          onChange={(e) => {
            setQ(e.target.value);
            setError(null);
          }}
          placeholder="Find an issue by title or HP-12…"
          aria-label="Find an issue to link"
          disabled={pending}
          className="min-w-48 flex-1 text-sm"
        />
      </div>
      {q.trim() && (
        <ul className="mt-2 max-h-64 overflow-y-auto">
          {results.length === 0 ? (
            <li className="py-1.5 text-sm text-[var(--muted)]">No matching issues.</li>
          ) : (
            results.map((r) => (
              <li key={r.id}>
                <button
                  type="button"
                  disabled={pending}
                  onClick={() => add(r.id)}
                  className="flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-left text-sm hover:bg-[var(--accent-soft)] disabled:opacity-50"
                >
                  <TypeGlyph type={r.type} />
                  <span className="font-mono text-xs text-[var(--muted)]">{issueKey(r.key)}</span>
                  <span className="min-w-0 flex-1 truncate">{r.title}</span>
                  <StatusBadge status={r.status} />
                </button>
              </li>
            ))
          )}
        </ul>
      )}
      {error && (
        <p role="alert" className="mt-2 text-sm text-[var(--danger)]">
          {error}
        </p>
      )}
    </div>
  );
}
