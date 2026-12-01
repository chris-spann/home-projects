"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, useTransition } from "react";
import { deleteIssueAction } from "@/app/actions/issues";
import { useConfirm } from "@/components/useConfirm";
import { childTypeFor } from "@/lib/issues-view/form";
import { ISSUE_TYPES } from "@/lib/types";
import { useIssueEditor } from "./IssueEditor";
import { itemHref } from "@/lib/routes";

/** "⋯" menu: the full edit form (for those who prefer it), add child, map, delete. */
export default function ActionsMenu({ mapHref }: { mapHref: string }) {
  const { issue } = useIssueEditor();
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const { confirm, dialog } = useConfirm();
  const rootRef = useRef<HTMLDivElement>(null);
  const childType = childTypeFor(issue.type);
  const childLabel = ISSUE_TYPES.find((t) => t.value === childType)?.label.toLowerCase();

  useEffect(() => {
    if (!open) return;
    const onDown = (e: PointerEvent) => {
      if (!rootRef.current?.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    document.addEventListener("pointerdown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("pointerdown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  async function remove() {
    setOpen(false);
    const n = issue.childCount;
    const extra =
      n > 0
        ? ` Everything inside it (${n} item${n === 1 ? "" : "s"}), plus notes, quotes and photos, goes too.`
        : " Its notes, quotes and photos go too.";
    if (!(await confirm(`Delete “${issue.title}”?${extra} This can't be undone.`))) return;
    startTransition(async () => {
      const res = await deleteIssueAction(issue.id);
      if (!res.ok) return setError(res.error);
      router.push(issue.type === "epic" ? "/" : "/tasks");
      router.refresh();
    });
  }

  const item =
    "flex w-full items-center gap-2.5 px-3 py-2 text-left text-sm hover:bg-[var(--accent-soft)] hover:text-[var(--accent)]";

  return (
    <div ref={rootRef} className="relative">
      {dialog}
      <button
        type="button"
        aria-label="More actions"
        aria-haspopup="menu"
        aria-expanded={open}
        disabled={pending}
        onClick={() => setOpen((o) => !o)}
        className="flex h-10 w-10 items-center justify-center rounded-lg text-[var(--muted)] ring-1 ring-[var(--border)] ring-inset hover:bg-[var(--surface)] hover:text-[var(--ink)]"
      >
        <svg viewBox="0 0 16 16" className="h-4 w-4" fill="currentColor" aria-hidden="true">
          <circle cx="3" cy="8" r="1.5" />
          <circle cx="8" cy="8" r="1.5" />
          <circle cx="13" cy="8" r="1.5" />
        </svg>
      </button>
      {open && (
        <div
          role="menu"
          className="absolute right-0 z-40 mt-2 w-60 overflow-hidden rounded-xl border border-[var(--border)] bg-[var(--surface)] py-1 shadow-lg"
        >
          <Link role="menuitem" href={itemHref(issue, "?edit=1")} className={item}>
            <span aria-hidden="true" className="w-4 text-center">
              ✎
            </span>{" "}
            Edit all fields in a form
          </Link>
          {childType && (
            <Link
              role="menuitem"
              href={`/tasks/new?type=${childType}&parent=${issue.id}`}
              className={item}
            >
              <span aria-hidden="true" className="w-4 text-center">
                +
              </span>{" "}
              Add {childLabel}
            </Link>
          )}
          <Link role="menuitem" href={mapHref} className={item}>
            <span aria-hidden="true" className="w-4 text-center">
              ⇢
            </span>{" "}
            Open dependency map
          </Link>
          <div className="my-1 border-t border-[var(--border)]" />
          <button
            role="menuitem"
            type="button"
            onClick={remove}
            className={`${item} !text-[var(--danger)] hover:!bg-[var(--danger)]/5`}
          >
            <span aria-hidden="true" className="w-4 text-center">
              🗑
            </span>{" "}
            Delete…
          </button>
        </div>
      )}
      {error && (
        <p role="alert" className="absolute right-0 mt-1 w-60 text-xs text-[var(--danger)]">
          {error}
        </p>
      )}
    </div>
  );
}
