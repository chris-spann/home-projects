import { describe, expect, it } from "vitest";
import {
  buildAttachmentKey,
  contentDisposition,
  isAllowedContentType,
  isDisplayableImage,
  isHeic,
  isInlineContentType,
  isValidAttachmentKey,
  normalizeContentType,
  resolveContentType,
  sanitizeFilename,
} from "./keys";

const ISSUE = "3f2504e0-4f89-11d3-9a0c-0305e82c3301";
const FILE_ID = "9b4bc728-db86-4275-afe6-ddc442e5057a";

describe("sanitizeFilename", () => {
  it.each([
    ["IMG_1234.JPG", "IMG_1234.JPG"],
    ["kitchen photo (1).jpg", "kitchen-photo-1.jpg"],
    ["../../etc/passwd", "passwd"],
    ["C:\\Users\\me\\receipt.pdf", "receipt.pdf"],
    ["..hidden", "hidden"],
    ["café menu.pdf", "cafe-menu.pdf"],
    ["a..b.pdf", "a.b.pdf"],
    ["日本語.pdf", "pdf"],
    ["", "file"],
    ["....", "file"],
    ["quote; rm -rf /", "file"],
  ])("%s -> %s", (input, expected) => {
    expect(sanitizeFilename(input)).toBe(expected);
  });

  it("only ever produces safe characters", () => {
    for (const name of ["a/b", "a\0b", "x\ny", "%2e%2e", "<script>.html", "  spaced  .txt"]) {
      expect(sanitizeFilename(name)).toMatch(/^[A-Za-z0-9_][A-Za-z0-9._-]*$/);
    }
  });

  it("truncates long names but keeps the extension", () => {
    const out = sanitizeFilename(`${"x".repeat(300)}.jpeg`);
    expect(out.length).toBeLessThanOrEqual(100);
    expect(out.endsWith(".jpeg")).toBe(true);
  });
});

describe("attachment keys", () => {
  it("builds issues/<issueId>/<uuid>-<safe name>", () => {
    expect(buildAttachmentKey(ISSUE, "My Receipt.pdf", FILE_ID)).toBe(
      `issues/${ISSUE}/${FILE_ID}-My-Receipt.pdf`,
    );
  });

  it("generates a fresh uuid per key", () => {
    const a = buildAttachmentKey(ISSUE, "x.jpg");
    const b = buildAttachmentKey(ISSUE, "x.jpg");
    expect(a).not.toBe(b);
    expect(isValidAttachmentKey(a, ISSUE)).toBe(true);
  });

  it("refuses a non-uuid issue id", () => {
    expect(() => buildAttachmentKey("../other", "x.jpg")).toThrow();
  });

  it("validates key shape and issue ownership", () => {
    const key = buildAttachmentKey(ISSUE, "a.jpg", FILE_ID);
    expect(isValidAttachmentKey(key)).toBe(true);
    expect(isValidAttachmentKey(key, ISSUE)).toBe(true);
    expect(isValidAttachmentKey(key, FILE_ID)).toBe(false);
    expect(isValidAttachmentKey(`issues/${ISSUE}/../../secret`)).toBe(false);
    expect(isValidAttachmentKey(`issues/${ISSUE}/${FILE_ID}-a/b.jpg`)).toBe(false);
    expect(isValidAttachmentKey(`other/${ISSUE}/${FILE_ID}-a.jpg`)).toBe(false);
    expect(isValidAttachmentKey(`issues/${ISSUE}/${FILE_ID}-..jpg`)).toBe(false);
  });
});

describe("content types", () => {
  it("normalizes case and parameters", () => {
    expect(normalizeContentType("Image/JPEG; charset=binary")).toBe("image/jpeg");
  });

  it("allows photos and documents but not active content", () => {
    expect(isAllowedContentType("image/jpeg")).toBe(true);
    expect(isAllowedContentType("image/heic")).toBe(true);
    expect(isAllowedContentType("application/pdf")).toBe(true);
    expect(isAllowedContentType("text/html")).toBe(false);
    expect(isAllowedContentType("image/svg+xml")).toBe(false);
    expect(isAllowedContentType("application/javascript")).toBe(false);
  });

  it("serves only safe types inline", () => {
    expect(isInlineContentType("image/png")).toBe(true);
    expect(isInlineContentType("application/pdf")).toBe(true);
    expect(isInlineContentType("application/zip")).toBe(false);
    expect(isInlineContentType("image/heic")).toBe(false);
  });

  it("fills in empty browser types from the extension (iPhone HEIC)", () => {
    expect(resolveContentType("IMG_0001.HEIC", "")).toBe("image/heic");
    expect(resolveContentType("scan.pdf", "application/octet-stream")).toBe("application/pdf");
    expect(resolveContentType("mystery.bin", "")).toBe("application/octet-stream");
    expect(resolveContentType("photo.jpg", "image/jpeg")).toBe("image/jpeg");
    expect(isHeic("IMG_0001.heic", "")).toBe(true);
    expect(isHeic("IMG_0001.jpg", "image/heif")).toBe(true);
    expect(isHeic("IMG_0001.jpg", "image/jpeg")).toBe(false);
  });

  it("knows which images an <img> can show", () => {
    expect(isDisplayableImage("image/webp")).toBe(true);
    expect(isDisplayableImage("image/heic")).toBe(false);
    expect(isDisplayableImage("application/pdf")).toBe(false);
  });
});

describe("contentDisposition", () => {
  it("quotes an ASCII fallback and adds a UTF-8 filename*", () => {
    expect(contentDisposition('café "menu".pdf', true)).toBe(
      `inline; filename="caf_ _menu_.pdf"; filename*=UTF-8''caf%C3%A9%20%22menu%22.pdf`,
    );
    expect(contentDisposition("a.zip", false)).toMatch(/^attachment; /);
  });
});
