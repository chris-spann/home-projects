// Browser-safe (no Node imports): shared by the upload UI and the server.

export const MAX_UPLOAD_BYTES = 25 * 1024 * 1024; // 25 MB

// Types we accept. Anything else is refused — in particular text/html and image/svg+xml, which
// could run script if a browser ever rendered them from our origin.
const ALLOWED_TYPES = new Set([
  "image/jpeg",
  "image/png",
  "image/gif",
  "image/webp",
  "image/avif",
  "image/heic",
  "image/heif",
  "application/pdf",
  "text/plain",
  "text/csv",
  "application/msword",
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  "application/vnd.ms-excel",
  "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  "application/vnd.oasis.opendocument.text",
  "application/vnd.oasis.opendocument.spreadsheet",
  "application/zip",
  "application/octet-stream",
]);

/** Lower-cases and strips parameters ("image/JPEG; foo" -> "image/jpeg"). */
export function normalizeContentType(type: string): string {
  return (type.split(";")[0] ?? "").trim().toLowerCase();
}

export function isAllowedContentType(type: string): boolean {
  return ALLOWED_TYPES.has(normalizeContentType(type));
}

/** Types browsers can display inline safely; everything else is served as a download. */
const INLINE_TYPES = new Set([
  "image/jpeg",
  "image/png",
  "image/gif",
  "image/webp",
  "image/avif",
  "application/pdf",
  "text/plain",
]);

export function isInlineContentType(type: string): boolean {
  return INLINE_TYPES.has(normalizeContentType(type));
}

/** Images a browser can render in an <img> (HEIC only works in Safari, so it isn't listed). */
const DISPLAYABLE_IMAGES = new Set([
  "image/jpeg",
  "image/png",
  "image/gif",
  "image/webp",
  "image/avif",
]);

export function isDisplayableImage(type: string): boolean {
  return DISPLAYABLE_IMAGES.has(normalizeContentType(type));
}

const EXTENSION_TYPES: Record<string, string> = {
  jpg: "image/jpeg",
  jpeg: "image/jpeg",
  png: "image/png",
  gif: "image/gif",
  webp: "image/webp",
  avif: "image/avif",
  heic: "image/heic",
  heif: "image/heif",
  pdf: "application/pdf",
  txt: "text/plain",
  csv: "text/csv",
  doc: "application/msword",
  docx: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  xls: "application/vnd.ms-excel",
  xlsx: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  odt: "application/vnd.oasis.opendocument.text",
  ods: "application/vnd.oasis.opendocument.spreadsheet",
  zip: "application/zip",
};

/**
 * The content type to upload with. Browsers often report "" for .heic (and sometimes other
 * types), so fall back to the extension, then to application/octet-stream.
 */
export function resolveContentType(filename: string, reported: string): string {
  const normalized = normalizeContentType(reported);
  if (normalized && normalized !== "application/octet-stream") return normalized;
  const ext = filename.toLowerCase().split(".").pop() ?? "";
  return EXTENSION_TYPES[ext] ?? "application/octet-stream";
}

export function isHeic(filename: string, reported: string): boolean {
  const t = resolveContentType(filename, reported);
  return t === "image/heic" || t === "image/heif";
}
