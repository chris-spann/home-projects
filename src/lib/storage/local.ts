// Local-disk attachment storage for development (used when no S3 bucket is configured).
// Files live under ./data/uploads (gitignored with the rest of ./data).
import "server-only";
import { createWriteStream } from "node:fs";
import { mkdir, readFile, rename, rm, stat } from "node:fs/promises";
import path from "node:path";
import { Readable } from "node:stream";
import { pipeline } from "node:stream/promises";
import { Transform } from "node:stream";
import { randomUUID } from "node:crypto";
import { UPLOAD_URL_TTL_SECONDS, isValidAttachmentKey } from "./keys";
import { buildLocalUploadUrl } from "./local-signing";
import type { LocalAttachmentStorage } from "./types";

export class UploadTooLargeError extends Error {}

export function createLocalStorage(rootDir: string): LocalAttachmentStorage {
  const root = path.resolve(rootDir);

  function filePath(key: string): string {
    if (!isValidAttachmentKey(key)) throw new Error("Invalid attachment key");
    const full = path.resolve(root, ...key.split("/"));
    if (!full.startsWith(root + path.sep)) throw new Error("Invalid attachment key");
    return full;
  }

  return {
    kind: "local",
    filePath,

    async createUploadUrl(key, contentType, sizeBytes) {
      filePath(key); // validate
      const exp = Math.floor(Date.now() / 1000) + UPLOAD_URL_TTL_SECONDS;
      return buildLocalUploadUrl({ key, contentType, sizeBytes, exp });
    },

    async stat(key) {
      try {
        const s = await stat(filePath(key));
        return s.isFile() ? { sizeBytes: s.size } : null;
      } catch {
        return null;
      }
    },

    async read(key, maxBytes) {
      try {
        const full = filePath(key);
        const s = await stat(full);
        if (!s.isFile() || s.size > maxBytes) return null;
        return new Uint8Array(await readFile(full));
      } catch {
        return null;
      }
    },

    async deleteObjects(keys) {
      await Promise.all(
        keys.filter((k) => isValidAttachmentKey(k)).map((k) => rm(filePath(k), { force: true })),
      );
    },

    async write(key, body, maxBytes) {
      const dest = filePath(key);
      await mkdir(path.dirname(dest), { recursive: true });
      const tmp = `${dest}.${randomUUID()}.part`;
      let written = 0;
      const limit = new Transform({
        transform(chunk: Buffer, _enc, cb) {
          written += chunk.length;
          if (written > maxBytes) cb(new UploadTooLargeError("File too large"));
          else cb(null, chunk);
        },
      });
      try {
        await pipeline(
          Readable.fromWeb(body as import("node:stream/web").ReadableStream),
          limit,
          createWriteStream(tmp),
        );
        await rename(tmp, dest);
      } catch (err) {
        await rm(tmp, { force: true });
        throw err;
      }
      return written;
    },
  };
}
