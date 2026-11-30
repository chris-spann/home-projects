// Dependency-free so proxy.ts can import it in any runtime.
//
// `__Host-` makes the browser refuse the cookie unless it's Secure, Path=/ and has no Domain —
// so it can only be set over HTTPS by this exact host. Plain-HTTP localhost can't use it, hence
// the dev name.
export const SECURE_COOKIE_NAME = "__Host-hp_session";
export const DEV_COOKIE_NAME = "hp_session";
export const SESSION_COOKIE_NAMES = [SECURE_COOKIE_NAME, DEV_COOKIE_NAME] as const;
