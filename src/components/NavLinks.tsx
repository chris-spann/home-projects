"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

// Day-to-day destinations only. The dependency map lives on Projects (and each issue's
// Dependencies section); Rooms and account settings live under the user menu.
const HEADER_NAV = [
  { href: "/", label: "Issues" },
  { href: "/projects", label: "Projects" },
  { href: "/vendors", label: "Contractors" },
];

function isActive(pathname: string, href: string) {
  if (href === "/") return pathname === "/" || pathname.startsWith("/issues");
  if (href === "/projects")
    return pathname.startsWith("/projects") || pathname.startsWith("/graph");
  if (href === "/account") return pathname.startsWith("/account") || pathname.startsWith("/rooms");
  return pathname === href || pathname.startsWith(`${href}/`);
}

/** Inline header links (desktop). */
export function HeaderNav() {
  const pathname = usePathname();
  return (
    <>
      {HEADER_NAV.map((n) => (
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

const icon = "h-5 w-5";
const TABS = [
  {
    href: "/",
    label: "Issues",
    icon: (
      <svg
        className={icon}
        viewBox="0 0 20 20"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.7"
        strokeLinecap="round"
      >
        <path d="M7 5h10M7 10h10M7 15h10" />
        <circle cx="3.5" cy="5" r="1" fill="currentColor" stroke="none" />
        <circle cx="3.5" cy="10" r="1" fill="currentColor" stroke="none" />
        <circle cx="3.5" cy="15" r="1" fill="currentColor" stroke="none" />
      </svg>
    ),
  },
  {
    href: "/projects",
    label: "Projects",
    icon: (
      <svg
        className={icon}
        viewBox="0 0 20 20"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.7"
        strokeLinejoin="round"
      >
        <path d="M2.5 6.5a2 2 0 0 1 2-2h3l2 2h6a2 2 0 0 1 2 2v6a2 2 0 0 1-2 2h-11a2 2 0 0 1-2-2z" />
      </svg>
    ),
  },
  { href: "/issues/new", label: "New", icon: null },
  {
    href: "/vendors",
    label: "Pros",
    icon: (
      <svg
        className={icon}
        viewBox="0 0 20 20"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.7"
        strokeLinecap="round"
        strokeLinejoin="round"
      >
        <path d="M12.5 3.5a4 4 0 0 0-4.9 5.2L3 13.3V17h3.7l4.6-4.6a4 4 0 0 0 5.2-4.9l-2.4 2.4-2.6-.7-.7-2.6z" />
      </svg>
    ),
  },
  {
    href: "/account",
    label: "Me",
    icon: (
      <svg
        className={icon}
        viewBox="0 0 20 20"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.7"
        strokeLinecap="round"
      >
        <circle cx="10" cy="7" r="3.2" />
        <path d="M3.8 17a6.2 6.2 0 0 1 12.4 0" />
      </svg>
    ),
  },
];

/** Fixed bottom tab bar (phones), with a raised "+" for adding an issue. */
export function BottomNav() {
  const pathname = usePathname();
  return (
    <nav
      aria-label="Main"
      className="fixed inset-x-0 bottom-0 z-40 border-t border-[var(--border)] bg-[var(--surface)]/95 pb-[env(safe-area-inset-bottom)] backdrop-blur md:hidden"
    >
      <ul className="grid grid-cols-5 items-end">
        {TABS.map((t) => {
          if (t.href === "/issues/new") {
            return (
              <li key={t.href} className="flex justify-center">
                <Link
                  href={t.href}
                  aria-label="New issue"
                  className="-mt-5 mb-1 flex h-12 w-12 items-center justify-center rounded-full bg-[var(--accent)] text-2xl leading-none text-white shadow-lg ring-4 ring-[var(--bg)] active:scale-95"
                >
                  +
                </Link>
              </li>
            );
          }
          const active = isActive(pathname, t.href);
          return (
            <li key={t.href}>
              <Link
                href={t.href}
                aria-current={active ? "page" : undefined}
                className={`flex flex-col items-center gap-0.5 py-2 text-[11px] ${
                  active ? "font-semibold text-[var(--accent)]" : "text-[var(--muted)]"
                }`}
              >
                {t.icon}
                {t.label}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
