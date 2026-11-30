// "Presigned" URLs for the local-disk storage, mirroring S3: the upload URL carries the key,
// content type, size and expiry plus an HMAC over them, so the PUT route only accepts exactly
// what createUploadAction authorised.
import { createHmac, timingSafeEqual } from "node:crypto";

export interface LocalUploadGrant {
  key: string;
  contentType: string;
  sizeBytes: number;
  /** Expiry, seconds since epoch. */
  exp: number;
}

export const LOCAL_UPLOAD_PATH = "/api/attachments/upload";

function localSecret(): string {
  return process.env.SESSION_SECRET || "home-projects-local-dev-secret";
}

function mac(g: LocalUploadGrant, secret: string): string {
  return createHmac("sha256", secret)
    .update([g.key, g.contentType, String(g.sizeBytes), String(g.exp)].join("\n"))
    .digest("base64url");
}

export function buildLocalUploadUrl(g: LocalUploadGrant, secret = localSecret()): string {
  const qs = new URLSearchParams({
    key: g.key,
    type: g.contentType,
    size: String(g.sizeBytes),
    exp: String(g.exp),
    sig: mac(g, secret),
  });
  return `${LOCAL_UPLOAD_PATH}?${qs.toString()}`;
}

/** Returns the grant if the query string is authentic and unexpired, else null. */
export function verifyLocalUploadUrl(
  params: URLSearchParams,
  nowSeconds = Math.floor(Date.now() / 1000),
  secret = localSecret(),
): LocalUploadGrant | null {
  const key = params.get("key");
  const contentType = params.get("type");
  const sizeBytes = Number(params.get("size"));
  const exp = Number(params.get("exp"));
  const sig = params.get("sig");
  if (!key || !contentType || !sig || !Number.isInteger(sizeBytes) || !Number.isInteger(exp)) {
    return null;
  }
  if (exp < nowSeconds) return null;
  const grant = { key, contentType, sizeBytes, exp };
  const expected = Buffer.from(mac(grant, secret));
  const given = Buffer.from(sig);
  if (expected.length !== given.length || !timingSafeEqual(expected, given)) return null;
  return grant;
}
