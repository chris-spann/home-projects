// Next 16 "proxy" (formerly middleware). Optimistic auth gate only: it can just see whether a
// session cookie is present. Real validation (DB lookup, expiry) happens in requireUser /
// getCurrentUser, which every page, action and route handler calls.
import { NextResponse, type NextRequest } from "next/server";
import { PATH_HEADER } from "@/lib/auth/constants";
import { SESSION_COOKIE_NAMES } from "@/lib/auth/cookie-names";

const PUBLIC_PATHS = ["/login"];

function isPublic(pathname: string) {
  return PUBLIC_PATHS.some((p) => pathname === p || pathname.startsWith(`${p}/`));
}

export function proxy(request: NextRequest) {
  const { pathname, search } = request.nextUrl;
  const hasSession = SESSION_COOKIE_NAMES.some((name) => request.cookies.has(name));

  if (!hasSession && !isPublic(pathname)) {
    if (pathname.startsWith("/api/")) {
      return NextResponse.json({ error: "Not signed in" }, { status: 401 });
    }
    const url = request.nextUrl.clone();
    url.pathname = "/login";
    url.search = pathname === "/" ? "" : `?next=${encodeURIComponent(pathname + search)}`;
    return NextResponse.redirect(url);
  }

  // Forward the requested path so requireUser() can send people back after signing in.
  const requestHeaders = new Headers(request.headers);
  requestHeaders.set(PATH_HEADER, pathname + search);
  return NextResponse.next({ request: { headers: requestHeaders } });
}

export const config = {
  matcher: [
    // Everything except Next internals, static files, and the local-dev upload endpoint (it
    // checks auth itself, and going through proxy would buffer/truncate bodies over 10 MB).
    "/((?!_next/static|_next/image|api/attachments/upload|favicon\\.ico|icon\\.svg|manifest\\.webmanifest|robots\\.txt|.*\\.(?:png|jpg|jpeg|gif|svg|webp|ico|css|js|map|txt|woff2?)$).*)",
  ],
};
