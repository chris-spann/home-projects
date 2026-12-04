"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { signOutAction } from "@/app/actions/auth";

/** Avatar button that opens: name/email, Account, Rooms, Sign out. */
export default function UserMenuDropdown({ name, email }: { name: string; email: string }) {
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);
  const pathname = usePathname();
  const initial = name.trim().charAt(0).toUpperCase() || "?";

  // Close after navigating, on outside click, and on Escape.
  const [lastPath, setLastPath] = useState(pathname);
  if (pathname !== lastPath) {
    setLastPath(pathname);
    setOpen(false);
  }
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

  const item =
    "flex w-full items-center gap-2 px-3 py-2 text-left text-sm hover:bg-[var(--accent-soft)] hover:text-[var(--accent)]";

  return (
    <div ref={rootRef} className="relative">
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-haspopup="menu"
        aria-expanded={open}
        aria-label={`Account menu for ${name}`}
        className="flex items-center gap-2 rounded-full py-0.5 pr-1 pl-0.5 text-sm hover:bg-[var(--bg)] sm:pr-2"
      >
        <span
          aria-hidden="true"
          className="flex h-7 w-7 items-center justify-center rounded-full bg-[var(--accent-soft)] text-xs font-semibold text-[var(--accent)]"
        >
          {initial}
        </span>
        <span className="hidden sm:inline">{name}</span>
        <svg
          aria-hidden="true"
          viewBox="0 0 12 12"
          className={`hidden h-3 w-3 text-[var(--muted)] transition-transform sm:block ${open ? "rotate-180" : ""}`}
        >
          <path d="M3 4.5 6 7.5l3-3" fill="none" stroke="currentColor" strokeWidth="1.5" />
        </svg>
      </button>

      {open && (
        <div
          role="menu"
          className="absolute right-0 z-50 mt-2 w-56 overflow-hidden rounded-xl border border-[var(--border)] bg-[var(--surface)] shadow-lg"
        >
          <div className="border-b border-[var(--border)] px-3 py-2.5">
            <div className="text-sm font-semibold">{name}</div>
            <div className="truncate text-xs text-[var(--muted)]">{email}</div>
          </div>
          <Link role="menuitem" href="/account" className={item}>
            Account &amp; password
          </Link>
          <Link role="menuitem" href="/rooms" className={item}>
            Rooms
          </Link>
          <Link role="menuitem" href="/house" className={item}>
            Your house
          </Link>
          <form action={signOutAction} className="border-t border-[var(--border)]">
            <button role="menuitem" type="submit" className={`${item} text-[var(--danger)]`}>
              Sign out
            </button>
          </form>
        </div>
      )}
    </div>
  );
}
