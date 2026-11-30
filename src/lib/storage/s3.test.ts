// Presigning is pure SigV4 math: no network, fake credentials are enough.
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createS3Storage } from "./s3";

describe("S3 presigned URLs", () => {
  beforeEach(() => {
    vi.stubEnv("AWS_ACCESS_KEY_ID", "AKIDEXAMPLE");
    vi.stubEnv("AWS_SECRET_ACCESS_KEY", "example-secret");
    vi.stubEnv("AWS_PROFILE", "");
  });
  afterEach(() => vi.unstubAllEnvs());

  const key =
    "issues/3f2504e0-4f89-11d3-9a0c-0305e82c3301/9b4bc728-db86-4275-afe6-ddc442e5057a-a.jpg";

  it("PUT URL signs the exact Content-Type and Content-Length, expires in 5 minutes", async () => {
    const url = new URL(
      await createS3Storage("bucket", "us-east-1").createUploadUrl(key, "image/jpeg", 1234),
    );
    expect(url.hostname).toContain("bucket");
    expect(url.searchParams.get("X-Amz-SignedHeaders")).toBe("content-length;content-type;host");
    expect(url.searchParams.get("X-Amz-Expires")).toBe("300");
    // A checksum of the empty presign-time body would break the browser's real upload.
    expect([...url.searchParams.keys()].some((k) => /checksum/i.test(k))).toBe(false);
  });

  it("GET URL forces the stored type and disposition", async () => {
    const url = new URL(
      await createS3Storage("bucket", "us-east-1").getViewUrl(key, {
        contentType: "application/pdf",
        filename: "Quote.pdf",
        inline: false,
      }),
    );
    expect(url.searchParams.get("response-content-type")).toBe("application/pdf");
    expect(url.searchParams.get("response-content-disposition")).toMatch(/^attachment; /);
    expect(url.searchParams.get("X-Amz-Expires")).toBe("300");
  });
});
