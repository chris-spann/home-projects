import type { Metadata } from "next";
import Link from "next/link";
import HomeMark from "@/components/HomeMark";
import UserMenu from "@/components/UserMenu";
import "./globals.css";

export const metadata: Metadata = {
  title: "Home Projects",
  description: "Plan and track projects around the house",
};

const NAV = [
  { href: "/", label: "Issues" },
  { href: "/projects", label: "Projects" },
  { href: "/graph", label: "Dependencies" },
  { href: "/vendors", label: "Contractors" },
  { href: "/rooms", label: "Rooms" },
];

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>
        <div className="flex min-h-screen flex-col">
          <header className="border-b border-[var(--border)] bg-[var(--surface)]">
            <div className="mx-auto flex w-full max-w-7xl items-center justify-between px-4 py-3">
              <Link
                href="/"
                className="flex items-center gap-2 text-lg font-semibold tracking-tight"
              >
                <HomeMark />
                Home Projects
              </Link>
              <nav className="flex items-center gap-4 text-sm">
                {NAV.map((n) => (
                  <Link key={n.href} href={n.href} className="hover:text-[var(--accent)]">
                    {n.label}
                  </Link>
                ))}
                <Link
                  href="/issues/new"
                  className="rounded-lg bg-[var(--accent)] px-3 py-1.5 text-sm text-white hover:opacity-90"
                >
                  + New
                </Link>
                <UserMenu />
              </nav>
            </div>
          </header>
          <main className="mx-auto w-full max-w-7xl flex-1 px-4 py-6">{children}</main>
        </div>
      </body>
    </html>
  );
}
