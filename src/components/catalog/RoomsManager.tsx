"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { createRoomAction, deleteRoomAction, updateRoomAction } from "@/app/actions/catalog";
import type { Room } from "@/lib/types";
import { formatCents } from "@/lib/ui";
import type { RoomStats } from "@/lib/projects-view/catalog";
import { useConfirm } from "@/components/useConfirm";
import ColorPicker from "./ColorPicker";

export type RoomRow = Room & RoomStats;

export default function RoomsManager({ initialRooms }: { initialRooms: RoomRow[] }) {
  const router = useRouter();
  const { confirm, dialog: confirmDialog } = useConfirm();
  const [rooms, setRooms] = useState(initialRooms);
  const [name, setName] = useState("");
  const [color, setColor] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  async function handleAdd(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    if (!name.trim()) {
      setError("Give the room a name");
      return;
    }
    setSaving(true);
    try {
      const res = await createRoomAction({ name: name.trim(), color });
      if (!res.ok) {
        setError(res.error);
        return;
      }
      setRooms((prev) => [...prev, { ...res.data, openIssues: 0, estCents: 0 }]);
      setName("");
      setColor(null);
      router.refresh();
    } finally {
      setSaving(false);
    }
  }

  function replace(room: Room) {
    setRooms((prev) => prev.map((r) => (r.id === room.id ? { ...r, ...room } : r)));
  }

  async function handleDelete(room: RoomRow) {
    const note =
      room.openIssues > 0
        ? ` Its ${room.openIssues} open task${room.openIssues === 1 ? "" : "s"} will no longer have a room.`
        : "";
    if (!(await confirm(`Delete ${room.name}?${note}`))) return false;
    const res = await deleteRoomAction(room.id);
    if (!res.ok) return res.error;
    setRooms((prev) => prev.filter((r) => r.id !== room.id));
    router.refresh();
    return true;
  }

  return (
    <div className="max-w-2xl space-y-8">
      {confirmDialog}
      {rooms.length === 0 ? (
        <div className="rounded-xl border border-dashed border-[var(--border)] py-10 text-center text-sm text-[var(--muted)]">
          No rooms yet. Add the first one below.
        </div>
      ) : (
        <ul className="divide-y divide-[var(--border)] rounded-xl border border-[var(--border)] bg-[var(--surface)]">
          {rooms.map((r) => (
            <RoomItem key={r.id} room={r} onSaved={replace} onDelete={() => handleDelete(r)} />
          ))}
        </ul>
      )}

      <form
        onSubmit={handleAdd}
        className="space-y-4 rounded-xl border border-[var(--border)] bg-[var(--surface)] p-4"
      >
        <h2 className="text-sm font-medium">Add a room</h2>
        <div>
          <label htmlFor="roomName">Name</label>
          <input
            id="roomName"
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="Kitchen"
            className="mt-1 w-full"
          />
        </div>
        <div>
          <span className="mb-1 block text-[0.78rem] font-semibold tracking-[0.03em] text-[var(--muted)] uppercase">
            Colour
          </span>
          <ColorPicker idPrefix="new-room" value={color} onChange={setColor} disabled={saving} />
        </div>
        {error && <p className="text-sm text-[var(--danger)]">{error}</p>}
        <button
          type="submit"
          disabled={saving}
          className="rounded-lg bg-[var(--accent)] px-4 py-2 text-sm text-white hover:opacity-90 disabled:opacity-50"
        >
          {saving ? "Adding..." : "Add room"}
        </button>
      </form>
    </div>
  );
}

function RoomItem({
  room,
  onSaved,
  onDelete,
}: {
  room: RoomRow;
  onSaved: (room: Room) => void;
  /** Resolves true when deleted, false when cancelled, or an error message. */
  onDelete: () => Promise<boolean | string>;
}) {
  const router = useRouter();
  const [renaming, setRenaming] = useState(false);
  const [pickingColor, setPickingColor] = useState(false);
  const [draft, setDraft] = useState(room.name);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // The native picker fires on every drag step, so preview locally and save once it settles.
  const [colorPreview, setColorPreview] = useState<string | null | undefined>(undefined);
  const colorTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const shownColor = colorPreview !== undefined ? colorPreview : room.color;

  useEffect(
    () => () => {
      if (colorTimer.current) clearTimeout(colorTimer.current);
    },
    [],
  );

  function pickColor(color: string | null) {
    setColorPreview(color);
    if (colorTimer.current) clearTimeout(colorTimer.current);
    colorTimer.current = setTimeout(async () => {
      colorTimer.current = null;
      if (color !== room.color) await save({ color });
      setColorPreview(undefined);
    }, 400);
  }

  async function save(patch: { name?: string; color?: string | null }) {
    setError(null);
    setBusy(true);
    try {
      const res = await updateRoomAction(room.id, patch);
      if (!res.ok) {
        setError(res.error);
        return false;
      }
      onSaved(res.data);
      router.refresh();
      return true;
    } finally {
      setBusy(false);
    }
  }

  async function rename(e: React.FormEvent) {
    e.preventDefault();
    const next = draft.trim();
    if (!next) {
      setError("A room needs a name");
      return;
    }
    if (next === room.name || (await save({ name: next }))) setRenaming(false);
  }

  async function remove() {
    setError(null);
    setBusy(true);
    const result = await onDelete();
    if (typeof result === "string") {
      setError(result);
      setBusy(false);
    } else if (!result) {
      setBusy(false);
    }
  }

  return (
    <li className="px-4 py-3">
      <div className="flex items-center gap-3">
        <button
          type="button"
          onClick={() => setPickingColor((v) => !v)}
          aria-label={`Change colour of ${room.name}`}
          aria-expanded={pickingColor}
          title={shownColor ?? "No colour"}
          className={`h-5 w-5 shrink-0 rounded-md ${
            shownColor ? "" : "border border-dashed border-[var(--muted)]"
          }`}
          style={shownColor ? { background: shownColor } : undefined}
        />
        <div className="min-w-0 flex-1">
          {renaming ? (
            <form onSubmit={rename} className="flex items-center gap-2">
              <input
                autoFocus
                aria-label="Room name"
                value={draft}
                disabled={busy}
                onChange={(e) => setDraft(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Escape") {
                    setDraft(room.name);
                    setRenaming(false);
                    setError(null);
                  }
                }}
                className="w-full max-w-xs"
              />
              <button
                type="submit"
                disabled={busy}
                className="rounded-lg bg-[var(--accent)] px-3 py-1.5 text-sm text-white hover:opacity-90 disabled:opacity-50"
              >
                Save
              </button>
              <button
                type="button"
                onClick={() => {
                  setDraft(room.name);
                  setRenaming(false);
                  setError(null);
                }}
                className="rounded-lg border border-[var(--border)] px-3 py-1.5 text-sm hover:bg-[var(--bg)]"
              >
                Cancel
              </button>
            </form>
          ) : (
            <>
              <div className="truncate text-sm font-medium">{room.name}</div>
              <Link
                href={`/tasks?room=${room.id}`}
                className="text-xs text-[var(--muted)] hover:text-[var(--accent)] hover:underline"
              >
                {room.openIssues} open issue{room.openIssues === 1 ? "" : "s"}
                {" · "}
                {room.estCents > 0 ? `${formatCents(room.estCents)} est.` : "no estimate"}
              </Link>
            </>
          )}
        </div>
        {!renaming && (
          <div className="flex shrink-0 items-center gap-1">
            <button
              type="button"
              onClick={() => {
                setDraft(room.name);
                setRenaming(true);
              }}
              title="Rename"
              aria-label={`Rename ${room.name}`}
              className="inline-flex h-7 w-7 items-center justify-center rounded-md text-base leading-none text-[var(--muted)] hover:bg-[var(--accent-soft)] hover:text-[var(--accent)]"
            >
              ✎
            </button>
            <button
              type="button"
              onClick={remove}
              disabled={busy}
              title="Delete"
              aria-label={`Delete ${room.name}`}
              className="inline-flex h-7 w-7 items-center justify-center rounded-md text-base leading-none text-[var(--muted)] hover:bg-[var(--danger)]/10 hover:text-[var(--danger)] disabled:opacity-40"
            >
              ✕
            </button>
          </div>
        )}
      </div>
      {pickingColor && (
        <div className="mt-3 pl-8">
          <ColorPicker idPrefix={`room-${room.id}`} value={shownColor} onChange={pickColor} />
        </div>
      )}
      {error && <p className="mt-2 pl-8 text-sm text-[var(--danger)]">{error}</p>}
    </li>
  );
}
