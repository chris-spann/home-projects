"use server";
// CONTRACT: signatures fixed.
// Flow: createUploadAction -> browser PUTs the file to uploadUrl -> confirmUploadAction records it.
// Viewing: GET /api/attachments/[id] (redirects to a presigned S3 URL, or serves the local file in dev).
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireUser } from "@/lib/auth/session";
import * as repo from "@/lib/repo";
import {
  MAX_UPLOAD_BYTES,
  buildAttachmentKey,
  deleteObjects,
  getStorage,
  isAllowedContentType,
  isValidAttachmentKey,
  normalizeContentType,
} from "@/lib/storage";
import type { Attachment, AttachmentKind } from "@/lib/types";
import { ATTACHMENT_KINDS } from "@/lib/types";
import type { ActionResult } from "./result";

type UploadMeta = {
  issueId: string;
  filename: string;
  contentType: string;
  sizeBytes: number;
  kind: AttachmentKind;
};

const KINDS = ATTACHMENT_KINDS.map((k) => k.value) as [AttachmentKind, ...AttachmentKind[]];

const metaSchema = z.object({
  issueId: z.uuid(),
  filename: z.string().trim().min(1).max(255),
  contentType: z
    .string()
    .max(127)
    .transform((t) => normalizeContentType(t) || "application/octet-stream")
    .refine(isAllowedContentType, "That file type isn't supported"),
  sizeBytes: z
    .number()
    .int()
    .min(1, "That file is empty")
    .max(MAX_UPLOAD_BYTES, `Files must be ${MAX_UPLOAD_BYTES / 1024 / 1024} MB or smaller`),
  kind: z.enum(KINDS),
});

function firstIssue(err: z.ZodError): string {
  return err.issues[0]?.message ?? "Invalid upload";
}

function revalidateIssue() {
  revalidatePath("/tasks/[id]", "page");
  revalidatePath("/projects/[id]", "page");
}

/** Returns a URL the browser PUTs the file to (with header Content-Type = contentType). */
export async function createUploadAction(
  meta: UploadMeta,
): Promise<ActionResult<{ uploadUrl: string; s3Key: string }>> {
  await requireUser();
  const parsed = metaSchema.safeParse(meta);
  if (!parsed.success) return { ok: false, error: firstIssue(parsed.error) };
  const m = parsed.data;
  try {
    const s3Key = buildAttachmentKey(m.issueId, m.filename);
    const uploadUrl = await getStorage().createUploadUrl(s3Key, m.contentType, m.sizeBytes);
    return { ok: true, data: { uploadUrl, s3Key } };
  } catch (err) {
    console.error("createUploadAction failed", err);
    return { ok: false, error: "Couldn't start the upload" };
  }
}

export async function confirmUploadAction(
  meta: UploadMeta & { s3Key: string },
): Promise<ActionResult<Attachment>> {
  const user = await requireUser();
  const parsed = metaSchema.safeParse(meta);
  if (!parsed.success) return { ok: false, error: firstIssue(parsed.error) };
  const m = parsed.data;
  const s3Key = String(meta.s3Key ?? "");
  if (!isValidAttachmentKey(s3Key, m.issueId)) return { ok: false, error: "Invalid upload" };

  const storage = getStorage();
  const stored = await storage.stat(s3Key);
  if (!stored) return { ok: false, error: "The upload didn't arrive — please try again" };
  if (stored.sizeBytes > MAX_UPLOAD_BYTES || stored.sizeBytes < 1) {
    await deleteObjects([s3Key]);
    return { ok: false, error: "That file is too large" };
  }

  try {
    const attachment = await repo.addAttachment(
      {
        issueId: m.issueId,
        s3Key,
        filename: m.filename,
        contentType: m.contentType,
        sizeBytes: stored.sizeBytes,
        kind: m.kind,
      },
      user.id,
    );
    revalidateIssue();
    return { ok: true, data: attachment };
  } catch (err) {
    await deleteObjects([s3Key]);
    if (err instanceof repo.ValidationError || err instanceof repo.NotFoundError) {
      return { ok: false, error: err.message };
    }
    console.error("confirmUploadAction failed", err);
    return { ok: false, error: "Couldn't save the attachment" };
  }
}

export async function deleteAttachmentAction(id: string): Promise<ActionResult> {
  const user = await requireUser();
  if (!z.uuid().safeParse(id).success) return { ok: false, error: "Attachment not found" };
  try {
    const removed = await repo.deleteAttachment(id, user.id);
    await deleteObjects([removed.s3Key]);
    revalidateIssue();
    return { ok: true, data: undefined };
  } catch (err) {
    if (err instanceof repo.NotFoundError) return { ok: false, error: "Attachment not found" };
    console.error("deleteAttachmentAction failed", err);
    return { ok: false, error: "Couldn't delete the attachment" };
  }
}
