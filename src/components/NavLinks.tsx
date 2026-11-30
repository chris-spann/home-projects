"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

export const NAV = [
  { href: "/", label: "Issues", short: "Issues", icon: "☰" },
  { href: "/projects", label: "Projects", short: "Projects", icon: "◆" },
  { href: "/graph", label: "Dependencies", short: "Graph", icon: "⇢" },
  { href: "/vendors", label: "Contractors", short: "Pros", icon: "☎" },
  { href: "/rooms", label: "Rooms", short: "Rooms", icon: "⌂" },
];

function isActive(pathname: string, href: string) {
  if (href === "/") return pathname === "/" || pathname.startsWith("/issues");
  return pathname === href || pathname.startsWith(`${href}/`);
}

/** Inline header links (desktop). */
export function HeaderNav() {
  const pathname = usePathname();
  return (
    <>
      {NAV.map((n) => (
        <Link
          key={n.href}
          href={n.href}
          aria-current={isActive(pathname, n.href) ? "page" : undefined}
          className="hover:text-[var(--accent)] aria-[current=page]:font-semibold aria-[current=page]:text-[var(--accent)]"
        >
          {n.label}
        </Link>
      ))}
    </>
  );
}

/** Fixed bottom tab bar (phones). */
export function BottomNav() {
  const pathname = usePathname();
  return (
    <nav
      aria-label="Main"
      className="fixed inset-x-0 bottom-0 z-40 border-t border-[var(--border)] bg-[var(--surface)]/95 pb-[env(safe-area-inset-bottom)] backdrop-blur md:hidden"
    >
      <ul className="grid grid-cols-5">
        {NAV.map((n) => {
          const active = isActive(pathname, n.href);
          return (
            <li key={n.href}>
              <Link
                href={n.href}
                aria-current={active ? "page" : undefined}
                className={`flex flex-col items-center gap-0.5 py-2 text-[11px] ${
                  active ? "font-semibold text-[var(--accent)]" : "text-[var(--muted)]"
                }`}
              >
                <span aria-hidden="true" className="text-lg leading-none">
                  {n.icon}
                </span>
                {n.short}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
