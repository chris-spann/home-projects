import "server-only";
import {
  DeleteObjectsCommand,
  GetObjectCommand,
  HeadObjectCommand,
  PutObjectCommand,
  S3Client,
} from "@aws-sdk/client-s3";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";
import { UPLOAD_URL_TTL_SECONDS, VIEW_URL_TTL_SECONDS, contentDisposition } from "./keys";
import type { S3AttachmentStorage } from "./types";

export function createS3Storage(bucket: string, region?: string): S3AttachmentStorage {
  const client = new S3Client({
    region,
    // Newer SDKs add a CRC32 checksum of the (empty) body to presigned PUT URLs by default,
    // which makes the browser's real upload fail. Only send checksums where S3 requires them.
    requestChecksumCalculation: "WHEN_REQUIRED",
    responseChecksumValidation: "WHEN_REQUIRED",
  });

  return {
    kind: "s3",

    async createUploadUrl(key, contentType, sizeBytes) {
      const command = new PutObjectCommand({
        Bucket: bucket,
        Key: key,
        ContentType: contentType,
        ContentLength: sizeBytes,
      });
      // Sign Content-Type and Content-Length so the browser must send exactly the declared
      // type and size (the presigner leaves Content-Type unsigned by default).
      return getSignedUrl(client, command, {
        expiresIn: UPLOAD_URL_TTL_SECONDS,
        signableHeaders: new Set(["content-type", "content-length"]),
      });
    },

    async getViewUrl(key, { contentType, filename, inline }) {
      const command = new GetObjectCommand({
        Bucket: bucket,
        Key: key,
        ResponseContentType: contentType,
        ResponseContentDisposition: contentDisposition(filename, inline),
        ResponseCacheControl: "private, max-age=3600",
      });
      return getSignedUrl(client, command, { expiresIn: VIEW_URL_TTL_SECONDS });
    },

    async stat(key) {
      try {
        const res = await client.send(new HeadObjectCommand({ Bucket: bucket, Key: key }));
        return { sizeBytes: res.ContentLength ?? 0 };
      } catch (err) {
        const status = (err as { $metadata?: { httpStatusCode?: number } }).$metadata
          ?.httpStatusCode;
        if (status === 404 || status === 403) return null;
        throw err;
      }
    },

    async read(key, maxBytes) {
      try {
        const res = await client.send(new GetObjectCommand({ Bucket: bucket, Key: key }));
        if (!res.Body || (res.ContentLength ?? 0) > maxBytes) {
          res.Body?.transformToWebStream().cancel();
          return null;
        }
        const bytes = await res.Body.transformToByteArray();
        return bytes.length > maxBytes ? null : bytes;
      } catch (err) {
        const status = (err as { $metadata?: { httpStatusCode?: number } }).$metadata
          ?.httpStatusCode;
        if (status === 404 || status === 403) return null;
        throw err;
      }
    },

    async deleteObjects(keys) {
      const unique = [...new Set(keys.filter(Boolean))];
      for (let i = 0; i < unique.length; i += 1000) {
        const batch = unique.slice(i, i + 1000);
        await client.send(
          new DeleteObjectsCommand({
            Bucket: bucket,
            Delete: { Objects: batch.map((Key) => ({ Key })), Quiet: true },
          }),
        );
      }
    },
  };
}
