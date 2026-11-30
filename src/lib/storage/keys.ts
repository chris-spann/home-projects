// Pure helpers for attachment object keys (unit-tested). Server-side: imports node:crypto.
import { randomUUID } from "node:crypto";

export * from "./content-types";
export const UPLOAD_URL_TTL_SECONDS = 5 * 60;
export const VIEW_URL_TTL_SECONDS = 5 * 60;

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export const isUuid = (s: string) => UUID_RE.test(s);

const MAX_NAME_LENGTH = 100;

/**
 * Make a filename safe for an S3 key / local path: ASCII letters, digits, ".", "-", "_" only,
 * no leading dots, no path separators, at most 100 chars (keeping the extension).
 */
export function sanitizeFilename(name: string): string {
  const base = name.split(/[\\/]/).pop() ?? "";
  let safe = base
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "") // strip accents: é -> e
    .replace(/[^A-Za-z0-9._-]+/g, "-")
    .replace(/-{2,}/g, "-")
    .replace(/-?\.-?/g, ".") // "photo (1).jpg" -> "photo-1.jpg", not "photo-1-.jpg"
    .replace(/\.{2,}/g, ".")
    .replace(/^[.-]+/, "")
    .replace(/[.-]+$/, "");
  if (safe.length > MAX_NAME_LENGTH) {
    const dot = safe.lastIndexOf(".");
    const ext = dot > 0 && safe.length - dot <= 10 ? safe.slice(dot) : "";
    safe = safe.slice(0, MAX_NAME_LENGTH - ext.length).replace(/[.-]+$/, "") + ext;
  }
  return safe || "file";
}

/** `issues/<issueId>/<uuid>-<safe filename>` */
export function buildAttachmentKey(
  issueId: string,
  filename: string,
  id: string = randomUUID(),
): string {
  if (!isUuid(issueId)) throw new Error("Invalid issue id");
  return `issues/${issueId.toLowerCase()}/${id}-${sanitizeFilename(filename)}`;
}

const KEY_RE =
  /^issues\/([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})\/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}-[A-Za-z0-9_][A-Za-z0-9._-]{0,99}$/;

/** True if `key` has exactly the shape buildAttachmentKey produces (optionally for this issue). */
export function isValidAttachmentKey(key: string, issueId?: string): boolean {
  const m = KEY_RE.exec(key);
  if (!m || key.includes("..")) return false;
  return issueId ? m[1] === issueId.toLowerCase() : true;
}

/** RFC 6266 Content-Disposition with an ASCII fallback and a UTF-8 filename*. */
export function contentDisposition(filename: string, inline: boolean): string {
  const ascii = filename.replace(/[^\x20-\x7e]/g, "_").replace(/["\\]/g, "_") || "file";
  const encoded = encodeURIComponent(filename).replace(
    /['()*]/g,
    (c) => `%${c.charCodeAt(0).toString(16).toUpperCase()}`,
  );
  return `${inline ? "inline" : "attachment"}; filename="${ascii}"; filename*=UTF-8''${encoded}`;
}
