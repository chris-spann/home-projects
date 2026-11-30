// Local-dev upload target (stands in for an S3 presigned PUT). Excluded from proxy.ts so large
// bodies aren't buffered there; it checks the session and the signed upload grant itself.
import { NextResponse, type NextRequest } from "next/server";
import { getCurrentUser } from "@/lib/auth/session";
import { MAX_UPLOAD_BYTES, getStorage, normalizeContentType } from "@/lib/storage";
import { UploadTooLargeError } from "@/lib/storage/local";
import { verifyLocalUploadUrl } from "@/lib/storage/local-signing";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const fail = (status: number, error: string) => NextResponse.json({ error }, { status });

export async function PUT(request: NextRequest) {
  const storage = getStorage();
  if (storage.kind !== "local") return fail(404, "Not found");
  if (!(await getCurrentUser())) return fail(401, "Not signed in");

  const grant = verifyLocalUploadUrl(request.nextUrl.searchParams);
  if (!grant) return fail(403, "Upload link is invalid or expired");

  const sentType = normalizeContentType(request.headers.get("content-type") ?? "");
  if (sentType !== normalizeContentType(grant.contentType)) {
    return fail(400, "Content-Type doesn't match the upload request");
  }
  const declared = request.headers.get("content-length");
  if (declared !== null && Number(declared) !== grant.sizeBytes) {
    return fail(400, "File size doesn't match the upload request");
  }
  if (!request.body) return fail(400, "Missing file body");

  try {
    const written = await storage.write(
      grant.key,
      request.body,
      Math.min(grant.sizeBytes, MAX_UPLOAD_BYTES),
    );
    if (written !== grant.sizeBytes) {
      await storage.deleteObjects([grant.key]);
      return fail(400, "File size doesn't match the upload request");
    }
  } catch (err) {
    if (err instanceof UploadTooLargeError) return fail(413, "File too large");
    throw err;
  }
  return new NextResponse(null, { status: 200 });
}
