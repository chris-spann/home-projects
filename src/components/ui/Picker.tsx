"use client";

// The one way to choose a value anywhere in the app (status, priority, people, rooms, …):
// a button that opens a searchable list. Desktop: a popover anchored to the button.
// Phones: a bottom sheet. Rendered in a portal so table overflow never clips it.

import { useCallback, useEffect, useId, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";

export interface PickerOption<V extends string> {
  value: V;
  label: string;
  icon?: React.ReactNode;
  hint?: string;
}

const PANEL_W = 248;

export default function Picker<V extends string>({
  value,
  options,
  onChange,
  label,
  children,
  className = "",
  searchable,
  disabled,
  title,
}: {
  value: V;
  options: PickerOption<V>[];
  onChange: (next: V) => void;
  /** Accessible name, and the sheet's heading on phones. */
  label: string;
  /** Button content. */
  children: React.ReactNode;
  className?: string;
  /** Show a filter box (defaults on for 8+ options). */
  searchable?: boolean;
  disabled?: boolean;
  title?: string;
}) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [active, setActive] = useState(0);
  const [pos, setPos] = useState<{ top?: number; bottom?: number; left: number } | null>(null);
  const [sheet, setSheet] = useState(false);
  const btnRef = useRef<HTMLButtonElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);
  const listId = useId();
  const showSearch = searchable ?? options.length >= 8;

  const q = query.trim().toLowerCase();
  const shown = q ? options.filter((o) => o.label.toLowerCase().includes(q)) : options;

  const place = useCallback(() => {
    const b = btnRef.current?.getBoundingClientRect();
    if (!b) return;
    const isSheet = window.innerWidth < 640;
    setSheet(isSheet);
    if (isSheet) return setPos({ left: 0 });
    const left = Math.min(Math.max(8, b.left), window.innerWidth - PANEL_W - 8);
    const below = window.innerHeight - b.bottom;
    setPos(
      below < 300 && b.top > below
        ? { bottom: window.innerHeight - b.top + 4, left }
        : { top: b.bottom + 4, left },
    );
  }, []);

  function openPanel() {
    if (disabled) return;
    setQuery("");
    setActive(
      Math.max(
        0,
        options.findIndex((o) => o.value === value),
      ),
    );
    place();
    setOpen(true);
  }
  const close = useCallback((refocus = true) => {
    setOpen(false);
    if (refocus) btnRef.current?.focus();
  }, []);

  useLayoutEffect(() => {
    if (!open) return;
    const panel = panelRef.current;
    (panel?.querySelector("input") ?? panel?.querySelector<HTMLElement>("[role=listbox]"))?.focus();
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const onDown = (e: PointerEvent) => {
      const t = e.target as Node;
      if (!panelRef.current?.contains(t) && !btnRef.current?.contains(t)) close(false);
    };
    const onScroll = (e: Event) => {
      if (!panelRef.current?.contains(e.target as Node)) place();
    };
    document.addEventListener("pointerdown", onDown);
    window.addEventListener("resize", place);
    window.addEventListener("scroll", onScroll, true);
    return () => {
      document.removeEventListener("pointerdown", onDown);
      window.removeEventListener("resize", place);
      window.removeEventListener("scroll", onScroll, true);
    };
  }, [open, close, place]);

  function choose(v: V) {
    close();
    if (v !== value) onChange(v);
  }

  function onKey(e: React.KeyboardEvent) {
    if (e.key === "Escape") {
      e.preventDefault();
      close();
    } else if (e.key === "ArrowDown") {
      e.preventDefault();
      setActive((a) => Math.min(shown.length - 1, a + 1));
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setActive((a) => Math.max(0, a - 1));
    } else if (e.key === "Enter") {
      e.preventDefault();
      const o = shown[active];
      if (o) choose(o.value);
    } else if (e.key === "Tab") {
      close(false);
    }
  }

  const panel =
    open && pos
      ? createPortal(
          <div data-no-row-link onClick={(e) => e.stopPropagation()}>
            {sheet && (
              <div className="fixed inset-0 z-[60] bg-black/30" onClick={() => close(false)} />
            )}
            <div
              ref={panelRef}
              onKeyDown={onKey}
              style={
                sheet
                  ? undefined
                  : { top: pos.top, bottom: pos.bottom, left: pos.left, width: PANEL_W }
              }
              className={
                sheet
                  ? "fixed inset-x-0 bottom-0 z-[61] max-h-[70vh] overflow-hidden rounded-t-2xl bg-[var(--surface)] pb-[env(safe-area-inset-bottom)] shadow-2xl"
                  : "fixed z-[61] overflow-hidden rounded-xl border border-[var(--border)] bg-[var(--surface)] shadow-xl"
              }
            >
              {sheet && (
                <div className="flex items-center justify-between border-b border-[var(--border)] px-4 py-3">
                  <span className="font-semibold">{label}</span>
                  <button
                    type="button"
                    onClick={() => close(false)}
                    className="text-sm text-[var(--accent)]"
                  >
                    Done
                  </button>
                </div>
              )}
              {showSearch && (
                <div className="border-b border-[var(--border)] p-1.5">
                  <input
                    value={query}
                    onChange={(e) => {
                      setQuery(e.target.value);
                      setActive(0);
                    }}
                    placeholder="Filter…"
                    aria-label={`Filter ${label}`}
                    aria-controls={listId}
                    className="w-full !border-0 !bg-transparent !outline-none"
                  />
                </div>
              )}
              <div
                id={listId}
                role="listbox"
                tabIndex={-1}
                aria-label={label}
                className={`overflow-y-auto p-1 outline-none ${sheet ? "max-h-[55vh]" : "max-h-72"}`}
              >
                {shown.length === 0 && (
                  <p className="px-3 py-2 text-sm text-[var(--muted)]">No matches</p>
                )}
                {shown.map((o, i) => {
                  const selected = o.value === value;
                  return (
                    <button
                      key={o.value}
                      type="button"
                      role="option"
                      aria-selected={selected}
                      onMouseEnter={() => setActive(i)}
                      onClick={() => choose(o.value)}
                      className={`flex w-full items-center gap-2.5 rounded-lg px-2.5 text-left text-sm ${
                        sheet ? "py-3" : "py-1.5"
                      } ${i === active ? "bg-[var(--accent-soft)]" : ""}`}
                    >
                      {o.icon && <span className="flex w-4 shrink-0 justify-center">{o.icon}</span>}
                      <span className="min-w-0 flex-1 truncate">
                        {o.label}
                        {o.hint && (
                          <span className="ml-1.5 text-xs text-[var(--muted)]">{o.hint}</span>
                        )}
                      </span>
                      {selected && (
                        <svg
                          viewBox="0 0 16 16"
                          className="h-4 w-4 text-[var(--accent)]"
                          aria-hidden="true"
                        >
                          <path
                            d="m3.5 8.5 3 3 6-6.5"
                            fill="none"
                            stroke="currentColor"
                            strokeWidth="1.8"
                            strokeLinecap="round"
                            strokeLinejoin="round"
                          />
                        </svg>
                      )}
                    </button>
                  );
                })}
              </div>
            </div>
          </div>,
          document.body,
        )
      : null;

  return (
    <>
      <button
        ref={btnRef}
        type="button"
        data-no-row-link
        disabled={disabled}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-label={label}
        title={title}
        onClick={(e) => {
          e.stopPropagation();
          if (open) close();
          else openPanel();
        }}
        onKeyDown={(e) => {
          if (!open && (e.key === "ArrowDown" || e.key === "ArrowUp")) {
            e.preventDefault();
            openPanel();
          }
        }}
        className={className}
      >
        {children}
      </button>
      {panel}
    </>
  );
}

/** Small chevron used inside picker triggers. */
export function Chevron({ className = "" }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 12 12"
      aria-hidden="true"
      className={`h-3 w-3 shrink-0 opacity-60 ${className}`}
    >
      <path
        d="M3 4.5 6 7.5l3-3"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.5"
        strokeLinecap="round"
      />
    </svg>
  );
}
