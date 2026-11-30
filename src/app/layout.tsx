import type { Metadata, Viewport } from "next";
import Link from "next/link";
import HomeMark from "@/components/HomeMark";
import { BottomNav, HeaderNav } from "@/components/NavLinks";
import UserMenu from "@/components/UserMenu";
import { getCurrentUser } from "@/lib/auth/session";
import "./globals.css";

export const metadata: Metadata = {
  title: "Home Projects",
  description: "Plan and track projects around the house",
  applicationName: "Home Projects",
  // "Add to Home Screen" opens it full-screen like an app.
  appleWebApp: { capable: true, title: "Home Projects", statusBarStyle: "default" },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  themeColor: "#3a6b52",
};

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const user = await getCurrentUser();
  return (
    <html lang="en">
      <body>
        <div className="flex min-h-screen flex-col">
          <header className="sticky top-0 z-30 border-b border-[var(--border)] bg-[var(--surface)] pt-[env(safe-area-inset-top)]">
            <div className="mx-auto flex w-full max-w-7xl items-center justify-between gap-3 px-4 py-3">
              <Link
                href="/"
                className="flex shrink-0 items-center gap-2 text-lg font-semibold tracking-tight"
              >
                <HomeMark />
                Home Projects
              </Link>
              {user && (
                <nav className="flex items-center gap-4 text-sm">
                  <span className="hidden items-center gap-4 md:flex">
                    <HeaderNav />
                  </span>
                  <Link
                    href="/issues/new"
                    className="hidden rounded-lg bg-[var(--accent)] px-3 py-1.5 text-sm whitespace-nowrap text-white hover:opacity-90 md:inline-block"
                  >
                    + New
                  </Link>
                  <UserMenu />
                </nav>
              )}
            </div>
          </header>
          <main
            className={`mx-auto w-full max-w-7xl flex-1 px-4 py-6 ${
              user ? "pb-[calc(5rem+env(safe-area-inset-bottom))] md:pb-6" : ""
            }`}
          >
            {children}
          </main>
          {user && <BottomNav />}
        </div>
      </body>
    </html>
  );
}
