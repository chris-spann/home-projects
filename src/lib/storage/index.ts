// Attachment storage: S3 when a bucket is configured (AWS), local disk otherwise (dev).
//
// Bucket name comes from S3_BUCKET (set explicitly on the Lambda by sst.config.ts) or, when
// running under `sst shell` / `sst dev`, from the linked `Uploads` resource.
import "server-only";
import path from "node:path";
import { createLocalStorage } from "./local";
import { createS3Storage } from "./s3";
import type { AttachmentStorage } from "./types";

export * from "./keys";
export type * from "./types";

function linkedBucketName(): string | undefined {
  const raw = process.env.SST_RESOURCE_Uploads;
  if (!raw) return undefined;
  try {
    return (JSON.parse(raw) as { name?: string }).name;
  } catch {
    return undefined;
  }
}

export function configuredBucket(): string | undefined {
  return process.env.S3_BUCKET || linkedBucketName() || undefined;
}

declare global {
  var __homeProjectsStorage: AttachmentStorage | undefined;
}

export function getStorage(): AttachmentStorage {
  if (!globalThis.__homeProjectsStorage) {
    const bucket = configuredBucket();
    globalThis.__homeProjectsStorage = bucket
      ? createS3Storage(bucket, process.env.S3_REGION || process.env.AWS_REGION)
      : createLocalStorage(process.env.UPLOADS_DIR ?? path.join(process.cwd(), "data", "uploads"));
  }
  return globalThis.__homeProjectsStorage;
}

/** Delete stored objects (e.g. after repo.deleteIssue returns deletedS3Keys). Never throws. */
export async function deleteObjects(keys: string[]): Promise<void> {
  if (!keys.length) return;
  try {
    await getStorage().deleteObjects(keys);
  } catch (err) {
    // Orphaned objects only cost storage; don't fail the user's action over it.
    console.error("Failed to delete attachment objects", { count: keys.length, err });
  }
}
