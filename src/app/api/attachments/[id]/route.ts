// View/download an attachment: auth check, then redirect to a short-lived presigned S3 URL
// (AWS) or stream the file from ./data/uploads (local dev). `?download=1` forces a download.
import { createReadStream } from "node:fs";
import { stat } from "node:fs/promises";
import { Readable } from "node:stream";
import { NextResponse, type NextRequest } from "next/server";
import { getCurrentUser } from "@/lib/auth/session";
import { getAttachment } from "@/lib/repo";
import {
  contentDisposition,
  getStorage,
  isAllowedContentType,
  isInlineContentType,
  isUuid,
  isValidAttachmentKey,
  normalizeContentType,
} from "@/lib/storage";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const fail = (status: number, error: string) => NextResponse.json({ error }, { status });

export async function GET(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!isUuid(id)) return fail(404, "Not found");
  if (!(await getCurrentUser())) return fail(401, "Not signed in");

  const attachment = await getAttachment(id);
  if (!attachment || !isValidAttachmentKey(attachment.s3Key)) return fail(404, "Not found");

  const type = isAllowedContentType(attachment.contentType)
    ? normalizeContentType(attachment.contentType)
    : "application/octet-stream";
  const download = request.nextUrl.searchParams.get("download") === "1";
  const inline = !download && isInlineContentType(type);

  const storage = getStorage();
  if (storage.kind === "s3") {
    const url = await storage.getViewUrl(attachment.s3Key, {
      contentType: type,
      filename: attachment.filename,
      inline,
    });
    const res = NextResponse.redirect(url, 302);
    // The presigned URL is valid for 5 minutes; let the browser reuse the redirect briefly.
    res.headers.set("Cache-Control", "private, max-age=240");
    return res;
  }

  const file = storage.filePath(attachment.s3Key);
  let size: number;
  try {
    size = (await stat(file)).size;
  } catch {
    return fail(404, "File missing");
  }
  const headers = new Headers({
    "Content-Type": type,
    "Content-Length": String(size),
    "Content-Disposition": contentDisposition(attachment.filename, inline),
    "Cache-Control": "private, max-age=3600",
    "X-Content-Type-Options": "nosniff",
  });
  // Belt and braces against anything rendering as a document from our origin. (Not for PDFs:
  // browsers refuse to run their PDF viewer inside a sandboxed document.)
  if (type !== "application/pdf") {
    headers.set("Content-Security-Policy", "sandbox; default-src 'none'; img-src 'self'");
  }
  const body = Readable.toWeb(createReadStream(file)) as ReadableStream<Uint8Array>;
  return new NextResponse(body, { headers });
}
