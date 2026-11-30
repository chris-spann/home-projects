"use client";

import { useOptimistic, useState, useSyncExternalStore, useTransition } from "react";
import { useRouter } from "next/navigation";
import {
  addNoteAction,
  addVendorNoteAction,
  deleteNoteAction,
  deleteVendorNoteAction,
  updateNoteAction,
  updateVendorNoteAction,
} from "@/app/actions/notes";
import { useConfirm } from "@/components/useConfirm";
import { formatTimestamp } from "@/lib/issues-view/format";
import type { BaseNote } from "@/lib/types";
import { SECTION_COLORS } from "@/lib/ui";
import { Card, SectionHeader } from "./bits";

const noop = () => () => {};

function ago(iso: string, now: number): string {
  const s = Math.max(0, (now - new Date(iso).getTime()) / 1000);
  if (s < 60) return "just now";
  if (s < 3600) return `${Math.floor(s / 60)}m ago`;
  if (s < 86400) return `${Math.floor(s / 3600)}h ago`;
  if (s < 2 * 86400) return "yesterday";
  if (s < 7 * 86400) return `${Math.floor(s / 86400)} days ago`;
  return formatTimestamp(iso).split(" · ")[0];
}

function When({ iso }: { iso: string }) {
  const text = useSyncExternalStore(
    noop,
    () => ago(iso, Date.now()),
    () => formatTimestamp(iso, { utc: true }).split(" · ")[0],
  );
  return (
    <time dateTime={iso} title={formatTimestamp(iso)}>
      {text}
    </time>
  );
}

type Pending = BaseNote & { pending?: boolean };

const ACTIONS = {
  issue: {
    add: addNoteAction,
    update: updateNoteAction,
    remove: deleteNoteAction,
    placeholder: "Add a note — what happened, what you found, what's next…",
  },
  vendor: {
    add: addVendorNoteAction,
    update: updateVendorNoteAction,
    remove: deleteVendorNoteAction,
    placeholder: "Add a note — a call, a quote they mentioned, who to ask for…",
  },
};

/** A running log: on a task (what happened, what's next) or about a contractor. */
export default function NotesSection({
  issueId,
  vendorId,
  notes,
  meId,
  meName,
}: {
  notes: BaseNote[];
  meId: string;
  meName: string;
} & ({ issueId: string; vendorId?: never } | { vendorId: string; issueId?: never })) {
  const subjectId = (issueId ?? vendorId)!;
  const actions = ACTIONS[issueId ? "issue" : "vendor"];
  const router = useRouter();
  const [list, addOptimistic] = useOptimistic<Pending[], Pending>(notes, (cur, n) => [n, ...cur]);
  const [, startTransition] = useTransition();
  const [draft, setDraft] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editDraft, setEditDraft] = useState("");
  const { confirm, dialog } = useConfirm();

  function post() {
    const body = draft.trim();
    if (!body) return;
    setDraft("");
    setError(null);
    const now = new Date().toISOString();
    startTransition(async () => {
      addOptimistic({
        id: `tmp-${now}`,
        authorId: meId,
        authorName: meName,
        body,
        createdAt: now,
        updatedAt: now,
        pending: true,
      });
      const res = await actions.add(subjectId, body);
      if (!res.ok) {
        setError(res.error);
        setDraft(body);
      } else router.refresh();
    });
  }

  function saveEdit(id: string) {
    const body = editDraft.trim();
    setEditingId(null);
    if (!body) return;
    startTransition(async () => {
      const res = await actions.update(id, body);
      if (!res.ok) setError(res.error);
      else router.refresh();
    });
  }

  async function remove(id: string) {
    if (!(await confirm("Delete this note?"))) return;
    startTransition(async () => {
      const res = await actions.remove(id);
      if (!res.ok) setError(res.error);
      else router.refresh();
    });
  }

  return (
    <Card>
      {dialog}
      <SectionHeader title="Notes" color={SECTION_COLORS[4]} count={list.length || undefined} />
      <div className="rounded-lg border border-[var(--border)] focus-within:border-[var(--accent)] focus-within:ring-1 focus-within:ring-[var(--accent)]">
        <textarea
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) {
              e.preventDefault();
              post();
            }
          }}
          aria-label="Add a note"
          placeholder={actions.placeholder}
          rows={2}
          className="block field-sizing-content min-h-16 w-full resize-none !border-0 !bg-transparent text-sm !outline-none"
        />
        <div className="flex items-center justify-end gap-3 px-2 pb-2">
          <span className="hidden text-[11px] text-[var(--muted)] sm:inline">⌘↵ to post</span>
          <button
            type="button"
            onClick={post}
            disabled={!draft.trim()}
            className="rounded-lg bg-[var(--accent)] px-3 py-1.5 text-xs font-semibold text-white hover:opacity-90 disabled:opacity-40"
          >
            Post note
          </button>
        </div>
      </div>
      {error && (
        <p role="alert" className="mt-2 text-sm text-[var(--danger)]">
          {error}
        </p>
      )}

      {list.length > 0 && (
        <ol className="mt-4 space-y-4">
          {list.map((n) => {
            const mine = n.authorId === meId;
            const name = n.authorName ?? "Someone";
            return (
              <li key={n.id} className={`group flex gap-3 ${n.pending ? "opacity-60" : ""}`}>
                <span className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-[var(--accent-soft)] text-xs font-semibold text-[var(--accent)]">
                  {name.charAt(0).toUpperCase()}
                </span>
                <div className="min-w-0 flex-1">
                  <div className="flex items-baseline gap-2 text-xs">
                    <span className="font-semibold text-[var(--ink)]">{name}</span>
                    <span className="text-[var(--muted)]">
                      <When iso={n.createdAt} />
                      {n.updatedAt !== n.createdAt && " · edited"}
                    </span>
                    {mine && !n.pending && editingId !== n.id && (
                      <span className="ml-auto flex gap-3 opacity-100 transition-opacity md:opacity-0 md:group-focus-within:opacity-100 md:group-hover:opacity-100">
                        <button
                          type="button"
                          onClick={() => {
                            setEditingId(n.id);
                            setEditDraft(n.body);
                          }}
                          className="text-[var(--muted)] hover:text-[var(--accent)]"
                        >
                          Edit
                        </button>
                        <button
                          type="button"
                          onClick={() => remove(n.id)}
                          className="text-[var(--muted)] hover:text-[var(--danger)]"
                        >
                          Delete
                        </button>
                      </span>
                    )}
                  </div>
                  {editingId === n.id ? (
                    <div className="mt-1">
                      <textarea
                        autoFocus
                        value={editDraft}
                        aria-label="Edit note"
                        onChange={(e) => setEditDraft(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === "Escape") setEditingId(null);
                          if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) saveEdit(n.id);
                        }}
                        className="field-sizing-content w-full text-sm"
                      />
                      <div className="mt-1 flex gap-2">
                        <button
                          type="button"
                          onClick={() => saveEdit(n.id)}
                          className="rounded-lg bg-[var(--accent)] px-3 py-1 text-xs font-semibold text-white"
                        >
                          Save
                        </button>
                        <button
                          type="button"
                          onClick={() => setEditingId(null)}
                          className="px-2 text-xs text-[var(--muted)]"
                        >
                          Cancel
                        </button>
                      </div>
                    </div>
                  ) : (
                    <p className="mt-0.5 text-sm leading-relaxed whitespace-pre-wrap">{n.body}</p>
                  )}
                </div>
              </li>
            );
          })}
        </ol>
      )}
    </Card>
  );
}
