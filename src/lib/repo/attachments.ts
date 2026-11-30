// Attachment rows only; S3 objects are handled by src/lib/s3.ts.
import { eq } from "drizzle-orm";
import * as t from "@/lib/db/schema";
import { ATTACHMENT_KINDS, type Attachment, type AttachmentKind } from "@/lib/types";
import { writeActivity } from "./activity";
import { getRepoDb, inTransaction, isUuid, nextTimestamp } from "./db";
import { NotFoundError, ValidationError } from "./errors";
import { toAttachment } from "./snapshot";

const KINDS = new Set(ATTACHMENT_KINDS.map((k) => k.value));

export async function addAttachment(
  input: {
    issueId: string;
    s3Key: string;
    filename: string;
    contentType: string;
    sizeBytes: number;
    kind: AttachmentKind;
  },
  actorId: string,
): Promise<Attachment> {
  if (!KINDS.has(input.kind)) throw new ValidationError(`Unknown attachment kind "${input.kind}"`);
  if (!input.s3Key.trim()) throw new ValidationError("Storage key is required");
  if (!input.filename.trim()) throw new ValidationError("Filename is required");
  if (!Number.isInteger(input.sizeBytes) || input.sizeBytes < 0) {
    throw new ValidationError("File size must be a whole number of bytes");
  }
  return inTransaction(async (tx) => {
    const [issue] = isUuid(input.issueId)
      ? await tx.select({ id: t.issues.id }).from(t.issues).where(eq(t.issues.id, input.issueId))
      : [];
    if (!issue) throw new ValidationError("Issue not found");
    const row = {
      id: crypto.randomUUID(),
      issueId: input.issueId,
      s3Key: input.s3Key,
      filename: input.filename.trim(),
      contentType: input.contentType || "application/octet-stream",
      sizeBytes: input.sizeBytes,
      kind: input.kind,
      uploadedBy: isUuid(actorId) ? actorId : null,
      createdAt: nextTimestamp(),
    };
    await tx.insert(t.attachments).values(row);
    await writeActivity(tx, [
      {
        issueId: row.issueId,
        actorId,
        action: "attachment_added",
        field: row.kind,
        newValue: row.filename,
      },
    ]);
    return toAttachment(row);
  });
}

export async function getAttachment(id: string): Promise<Attachment | null> {
  if (!isUuid(id)) return null;
  const db = await getRepoDb();
  const [row] = await db.select().from(t.attachments).where(eq(t.attachments.id, id));
  return row ? toAttachment(row) : null;
}

/** Returns the deleted row so the caller can delete the S3 object. */
export async function deleteAttachment(id: string, actorId: string): Promise<Attachment> {
  if (!isUuid(id)) throw new NotFoundError("Attachment not found");
  return inTransaction(async (tx) => {
    const [row] = await tx.select().from(t.attachments).where(eq(t.attachments.id, id));
    if (!row) throw new NotFoundError("Attachment not found");
    await tx.delete(t.attachments).where(eq(t.attachments.id, id));
    await writeActivity(tx, [
      {
        issueId: row.issueId,
        actorId,
        action: "attachment_removed",
        field: row.kind,
        oldValue: row.filename,
      },
    ]);
    return toAttachment(row);
  });
}
