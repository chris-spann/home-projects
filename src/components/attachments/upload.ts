// Browser-side upload helpers for AttachmentsPanel.
import { isHeic, resolveContentType } from "@/lib/storage/content-types";

export interface PreparedFile {
  blob: Blob;
  filename: string;
  contentType: string;
  /** Set when a HEIC conversion was attempted but failed (the original is uploaded instead). */
  conversionFailed?: boolean;
}

/** iPhone photos arrive as HEIC (often with an empty file.type); convert them to JPEG. */
export async function prepareFile(file: File): Promise<PreparedFile> {
  const contentType = resolveContentType(file.name, file.type);
  if (!isHeic(file.name, file.type)) return { blob: file, filename: file.name, contentType };
  try {
    const { default: heic2any } = await import("heic2any");
    const out = await heic2any({ blob: file, toType: "image/jpeg", quality: 0.85 });
    const blob = Array.isArray(out) ? out[0] : out;
    const filename = file.name.replace(/\.(heic|heif)$/i, "") + ".jpg";
    return { blob, filename, contentType: "image/jpeg" };
  } catch (err) {
    console.warn("HEIC conversion failed; uploading the original", err);
    return { blob: file, filename: file.name, contentType, conversionFailed: true };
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
