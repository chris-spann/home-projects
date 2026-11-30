"use client";

import { useEffect, useRef, useState } from "react";
import {
  COLUMN_BY_ID,
  isDefaultColumns,
  moveColumn,
  moveColumnTo,
  toggleColumn,
  type ColumnId,
  type ColumnPref,
} from "@/lib/issues-view/columns";

/** Header-row button that opens a panel to show/hide and reorder the issue table's columns. */
export default function ColumnsMenu({
  prefs,
  onChange,
  onReset,
}: {
  prefs: ColumnPref[];
  onChange: (next: ColumnPref[]) => void;
  onReset: () => void;
}) {
  const [open, setOpen] = useState(false);
  const [dragId, setDragId] = useState<ColumnId | null>(null);
  const rootRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => {
      if (!rootRef.current?.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    document.addEventListener("mousedown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  const iconBtn =
    "inline-flex h-6 w-6 items-center justify-center rounded-md text-xs text-[var(--muted)] hover:bg-[var(--accent-soft)] hover:text-[var(--accent)] disabled:opacity-30 disabled:hover:bg-transparent";

  return (
    <div ref={rootRef} className="relative" data-no-row-link>
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-expanded={open}
        aria-haspopup="dialog"
        title="Choose and reorder columns"
        className="inline-flex items-center gap-1 rounded-md px-1.5 py-1 text-xs font-medium tracking-normal normal-case hover:bg-[var(--accent-soft)] hover:text-[var(--accent)]"
      >
        <svg width="14" height="14" viewBox="0 0 16 16" aria-hidden="true" fill="currentColor">
          <rect x="1" y="2" width="4" height="12" rx="1" />
          <rect x="6" y="2" width="4" height="12" rx="1" opacity="0.6" />
          <rect x="11" y="2" width="4" height="12" rx="1" opacity="0.35" />
        </svg>
        Columns
      </button>

      {open && (
        <div
          role="dialog"
          aria-label="Columns"
          className="absolute right-0 z-20 mt-1 w-64 rounded-xl border border-[var(--border)] bg-[var(--surface)] p-2 text-sm font-normal tracking-normal text-[var(--ink)] normal-case shadow-lg"
        >
          <p className="eyebrow px-2 pt-1 pb-2">Show &amp; order · drag or use arrows</p>
          <ul>
            {prefs.map((p, idx) => {
              const def = COLUMN_BY_ID.get(p.id)!;
              return (
                <li
                  key={p.id}
                  draggable
                  onDragStart={(e) => {
                    setDragId(p.id);
                    e.dataTransfer.effectAllowed = "move";
                    e.dataTransfer.setData("text/plain", p.id);
                  }}
                  onDragOver={(e) => {
                    if (!dragId || dragId === p.id) return;
                    e.preventDefault();
                    onChange(moveColumnTo(prefs, dragId, p.id));
                  }}
                  onDragEnd={() => setDragId(null)}
                  onDrop={(e) => e.preventDefault()}
                  className={`flex items-center gap-2 rounded-lg px-1.5 py-1 hover:bg-[var(--bg)] ${
                    dragId === p.id ? "opacity-40" : ""
                  }`}
                >
                  <span className="cursor-grab text-xs text-[var(--muted)] select-none" aria-hidden>
                    ⠿
                  </span>
                  <label className="flex flex-1 cursor-pointer items-center gap-2 text-sm font-normal tracking-normal text-[var(--ink)] normal-case">
                    <input
                      type="checkbox"
                      checked={p.visible}
                      disabled={def.required}
                      onChange={() => onChange(toggleColumn(prefs, p.id))}
                      className="accent-[var(--accent)]"
                    />
                    <span className={p.visible ? "" : "text-[var(--muted)]"}>{def.label}</span>
                  </label>
                  <button
                    type="button"
                    className={iconBtn}
                    disabled={idx === 0}
                    onClick={() => onChange(moveColumn(prefs, p.id, -1))}
                    aria-label={`Move ${def.label} earlier`}
                  >
                    ↑
                  </button>
                  <button
                    type="button"
                    className={iconBtn}
                    disabled={idx === prefs.length - 1}
                    onClick={() => onChange(moveColumn(prefs, p.id, 1))}
                    aria-label={`Move ${def.label} later`}
                  >
                    ↓
                  </button>
                </li>
              );
            })}
          </ul>
          <div className="mt-1 flex items-center justify-between border-t border-[var(--border)] px-1.5 pt-2">
            <span className="text-xs text-[var(--muted)]">Saved to your account</span>
            <button
              type="button"
              onClick={onReset}
              disabled={isDefaultColumns(prefs)}
              className="text-xs text-[var(--accent)] hover:underline disabled:text-[var(--muted)] disabled:no-underline"
            >
              Reset to default
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
