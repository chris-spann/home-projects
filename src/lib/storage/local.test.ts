import { mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { buildAttachmentKey } from "./keys";
import { UploadTooLargeError, createLocalStorage } from "./local";
import { buildLocalUploadUrl, verifyLocalUploadUrl } from "./local-signing";

const ISSUE = "3f2504e0-4f89-11d3-9a0c-0305e82c3301";

function streamOf(text: string): ReadableStream<Uint8Array> {
  return new Blob([text]).stream();
}

describe("local storage", () => {
  let dir: string;
  beforeEach(async () => {
    dir = await mkdtemp(path.join(tmpdir(), "hp-uploads-"));
  });
  afterEach(async () => {
    await rm(dir, { recursive: true, force: true });
  });

  it("writes, stats and deletes objects under the root", async () => {
    const storage = createLocalStorage(dir);
    const key = buildAttachmentKey(ISSUE, "note.txt");
    expect(await storage.write(key, streamOf("hello"), 100)).toBe(5);
    expect(await storage.stat(key)).toEqual({ sizeBytes: 5 });
    expect(await readFile(storage.filePath(key), "utf8")).toBe("hello");
    expect(storage.filePath(key).startsWith(dir)).toBe(true);
    await storage.deleteObjects([key]);
    expect(await storage.stat(key)).toBeNull();
  });

  it("reads an object back, but not one over the size cap or one that's missing", async () => {
    const storage = createLocalStorage(dir);
    const key = buildAttachmentKey(ISSUE, "photo.jpg");
    await storage.write(key, streamOf("jpegbytes"), 100);
    expect(new TextDecoder().decode((await storage.read(key, 100))!)).toBe("jpegbytes");
    expect(await storage.read(key, 4)).toBeNull();
    expect(await storage.read(buildAttachmentKey(ISSUE, "gone.jpg"), 100)).toBeNull();
  });

  it("refuses bodies over the limit and leaves nothing behind", async () => {
    const storage = createLocalStorage(dir);
    const key = buildAttachmentKey(ISSUE, "big.txt");
    await expect(storage.write(key, streamOf("x".repeat(50)), 10)).rejects.toBeInstanceOf(
      UploadTooLargeError,
    );
    expect(await storage.stat(key)).toBeNull();
  });

  it("refuses keys that aren't attachment keys", () => {
    const storage = createLocalStorage(dir);
    expect(() => storage.filePath("../../etc/passwd")).toThrow();
    expect(() => storage.filePath(`issues/${ISSUE}/x`)).toThrow();
  });

  it("issues upload URLs that point at the local PUT route", async () => {
    const storage = createLocalStorage(dir);
    const key = buildAttachmentKey(ISSUE, "a.jpg");
    const url = await storage.createUploadUrl(key, "image/jpeg", 123);
    expect(url.startsWith("/api/attachments/upload?")).toBe(true);
    const grant = verifyLocalUploadUrl(new URL(url, "http://x").searchParams);
    expect(grant).toMatchObject({ key, contentType: "image/jpeg", sizeBytes: 123 });
  });
});

describe("local upload signing", () => {
  const grant = {
    key: `issues/${ISSUE}/9b4bc728-db86-4275-afe6-ddc442e5057a-a.jpg`,
    contentType: "image/jpeg",
    sizeBytes: 42,
    exp: 2_000_000_000,
  };
  const params = (url: string) => new URL(url, "http://x").searchParams;

  it("round-trips", () => {
    expect(verifyLocalUploadUrl(params(buildLocalUploadUrl(grant, "s")), 1, "s")).toEqual(grant);
  });

  it("rejects tampering, wrong secret and expiry", () => {
    const url = buildLocalUploadUrl(grant, "s");
    expect(verifyLocalUploadUrl(params(url.replace("size=42", "size=43")), 1, "s")).toBeNull();
    expect(
      verifyLocalUploadUrl(params(url.replace("image%2Fjpeg", "text%2Fhtml")), 1, "s"),
    ).toBeNull();
    expect(verifyLocalUploadUrl(params(url), 1, "other")).toBeNull();
    expect(verifyLocalUploadUrl(params(url), grant.exp + 1, "s")).toBeNull();
    expect(verifyLocalUploadUrl(new URLSearchParams("key=x"), 1, "s")).toBeNull();
  });
});
