"use client";

// Inline editing for the issue page. Every field saves itself through `save(patch)`, which
// applies the change optimistically, persists it, then refreshes server data. No Edit/Save mode.

import {
  createContext,
  useContext,
  useEffect,
  useOptimistic,
  useState,
  useTransition,
} from "react";
import { useRouter } from "next/navigation";
import { updateIssueAction } from "@/app/actions/issues";
import { syncStatusAndProgress } from "@/lib/domain/progress";
import type { IssuePatch, IssueWithMeta } from "@/lib/types";

interface EditorValue {
  issue: IssueWithMeta;
  save: (patch: IssuePatch) => void;
  pending: boolean;
}

const Ctx = createContext<EditorValue | null>(null);

export function useIssueEditor(): EditorValue {
  const v = useContext(Ctx);
  if (!v) throw new Error("useIssueEditor must be used inside <IssueEditor>");
  return v;
}

function applyPatch(cur: IssueWithMeta, patch: IssuePatch): IssueWithMeta {
  const next = { ...cur, ...patch } as IssueWithMeta;
  if (patch.status !== undefined || patch.progress !== undefined) {
    Object.assign(next, syncStatusAndProgress(cur, patch));
    if (!next.progressFromChildren) {
      next.progressPct = next.status === "done" ? 100 : (next.progress ?? 0);
    }
  }
  return next;
}

export default function IssueEditor({
  issue,
  children,
}: {
  issue: IssueWithMeta;
  children: React.ReactNode;
}) {
  const router = useRouter();
  const [optimistic, apply] = useOptimistic(issue, applyPatch);
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);

  useEffect(() => {
    if (!saved) return;
    const t = setTimeout(() => setSaved(false), 1600);
    return () => clearTimeout(t);
  }, [saved]);

  function save(patch: IssuePatch) {
    setError(null);
    startTransition(async () => {
      apply(patch);
      const res = await updateIssueAction(issue.id, patch);
      if (!res.ok) {
        setError(res.error);
        return;
      }
      setSaved(true);
      router.refresh();
    });
  }

  return (
    <Ctx.Provider value={{ issue: optimistic, save, pending }}>
      {children}
      <div
        aria-live="polite"
        className="pointer-events-none fixed right-4 bottom-[calc(5.5rem+env(safe-area-inset-bottom))] z-50 md:bottom-6"
      >
        {error ? (
          <div
            role="alert"
            className="pointer-events-auto flex items-center gap-3 rounded-lg bg-[var(--danger)] px-3.5 py-2 text-sm text-white shadow-lg"
          >
            {error}
            <button
              type="button"
              onClick={() => setError(null)}
              className="opacity-80 hover:opacity-100"
            >
              Dismiss
            </button>
          </div>
        ) : pending ? (
          <div className="rounded-lg bg-[var(--ink)]/85 px-3 py-1.5 text-xs text-white shadow">
            Saving…
          </div>
        ) : saved ? (
          <div className="rounded-lg bg-[var(--ink)]/85 px-3 py-1.5 text-xs text-white shadow">
            Saved
          </div>
        ) : null}
      </div>
    </Ctx.Provider>
  );
}
