// Browser-side upload helpers for AttachmentsPanel.
import { isHeic, resolveContentType } from "@/lib/storage/content-types";

export interface PreparedFile {
  blob: Blob;
  filename: string;
  contentType: string;
  /** Set when a HEIC conversion was attempted but failed (the original is uploaded instead). */
  conversionFailed?: boolean;
}

/** Longest edge for uploaded photos. Plenty for a phone or laptop screen, ~1 MB as JPEG. */
export const MAX_PHOTO_EDGE = 2560;
const RESIZABLE = new Set(["image/jpeg", "image/webp"]);

/**
 * iPhone photos arrive as HEIC (often with an empty file.type); convert them to JPEG. Then shrink
 * large JPEG/WebP photos (phone cameras produce 3–8 MB files) so uploads are quick on cellular.
 * Re-encoding also drops EXIF metadata such as GPS location. PNGs (screenshots, plans) are left
 * untouched.
 */
export async function prepareFile(file: File): Promise<PreparedFile> {
  let prepared: PreparedFile = {
    blob: file,
    filename: file.name,
    contentType: resolveContentType(file.name, file.type),
  };
  if (isHeic(file.name, file.type)) {
    try {
      const { default: heic2any } = await import("heic2any");
      const out = await heic2any({ blob: file, toType: "image/jpeg", quality: 0.85 });
      const blob = Array.isArray(out) ? out[0] : out;
      const filename = file.name.replace(/\.(heic|heif)$/i, "") + ".jpg";
      prepared = { blob, filename, contentType: "image/jpeg" };
    } catch (err) {
      console.warn("HEIC conversion failed; uploading the original", err);
      return { ...prepared, conversionFailed: true };
    }
  }
  if (RESIZABLE.has(prepared.contentType)) {
    const smaller = await downscalePhoto(prepared.blob);
    if (smaller) {
      const filename = prepared.filename.replace(/\.(jpe?g|webp)$/i, "") + ".jpg";
      prepared = { blob: smaller, filename, contentType: "image/jpeg" };
    }
  }
  return prepared;
}

/** Resized JPEG, or null if the photo is already small enough (or the browser can't decode it). */
async function downscalePhoto(blob: Blob): Promise<Blob | null> {
  if (typeof createImageBitmap !== "function") return null;
  let bitmap: ImageBitmap;
  try {
    // "from-image" applies the EXIF rotation so portrait phone photos stay upright.
    bitmap = await createImageBitmap(blob, { imageOrientation: "from-image" });
  } catch {
    return null;
  }
  try {
    const { width, height } = bitmap;
    const scale = Math.min(1, MAX_PHOTO_EDGE / Math.max(width, height));
    if (scale === 1 && blob.size < 1_500_000) return null;
    const canvas = document.createElement("canvas");
    canvas.width = Math.round(width * scale);
    canvas.height = Math.round(height * scale);
    const ctx = canvas.getContext("2d");
    if (!ctx) return null;
    ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    const out = await new Promise<Blob | null>((resolve) =>
      canvas.toBlob(resolve, "image/jpeg", 0.85),
    );
    return out && out.size < blob.size ? out : null;
  } finally {
    bitmap.close();
  }
}

/** PUT with progress (fetch can't report upload progress). Resolves on 2xx. */
export function putWithProgress(
  url: string,
  blob: Blob,
  contentType: string,
  onProgress: (fraction: number) => void,
): Promise<void> {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open("PUT", url);
    xhr.setRequestHeader("Content-Type", contentType);
    xhr.upload.onprogress = (e) => {
      if (e.lengthComputable) onProgress(e.loaded / e.total);
    };
    xhr.onload = () => {
      if (xhr.status >= 200 && xhr.status < 300) resolve();
      else reject(new Error(uploadErrorMessage(xhr.status)));
    };
    xhr.onerror = () => reject(new Error("Network error during upload"));
    xhr.onabort = () => reject(new Error("Upload cancelled"));
    xhr.send(blob);
  });
}

function uploadErrorMessage(status: number): string {
  if (status === 403) return "Upload was refused (link expired?) — try again";
  if (status === 413) return "File too large";
  if (status === 401) return "You've been signed out";
  return `Upload failed (${status})`;
}

export function formatBytes(n: number): string {
  if (n < 1024) return `${n} B`;
  if (n < 1024 * 1024) return `${(n / 1024).toFixed(0)} KB`;
  return `${(n / 1024 / 1024).toFixed(1)} MB`;
}
