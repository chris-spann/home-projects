"use server";
// CONTRACT: signatures fixed. Implementation owned by the infra/uploads work.
// Viewing: GET /api/attachments/[id] (redirects to a presigned S3 URL, or serves the local file in dev).
import type { Attachment, AttachmentKind } from "@/lib/types";
import type { ActionResult } from "./result";

const notYet = { ok: false as const, error: "Not implemented yet" };
type UploadMeta = {
  issueId: string;
  filename: string;
  contentType: string;
  sizeBytes: number;
  kind: AttachmentKind;
};

/** Returns a URL the browser PUTs the file to (with header Content-Type = contentType). */
export async function createUploadAction(
  meta: UploadMeta,
): Promise<ActionResult<{ uploadUrl: string; s3Key: string }>> {
  void meta;
  return notYet;
}
export async function confirmUploadAction(
  meta: UploadMeta & { s3Key: string },
): Promise<ActionResult<Attachment>> {
  void meta;
  return notYet;
}
export async function deleteAttachmentAction(id: string): Promise<ActionResult> {
  void id;
  return notYet;
}
