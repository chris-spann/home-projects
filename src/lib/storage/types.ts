export interface StoredObjectInfo {
  sizeBytes: number;
}

export interface ViewOptions {
  contentType: string;
  filename: string;
  /** false = force download (Content-Disposition: attachment). */
  inline: boolean;
}

interface BaseStorage {
  /** A URL the browser PUTs the file to, with header `Content-Type: <contentType>`. */
  createUploadUrl(key: string, contentType: string, sizeBytes: number): Promise<string>;
  /** Size of a stored object, or null if it doesn't exist (yet). */
  stat(key: string): Promise<StoredObjectInfo | null>;
  /** The object's bytes, or null if it doesn't exist or is bigger than maxBytes. */
  read(key: string, maxBytes: number): Promise<Uint8Array | null>;
  /** Best-effort bulk delete; missing keys are ignored. */
  deleteObjects(keys: string[]): Promise<void>;
}

export interface S3AttachmentStorage extends BaseStorage {
  kind: "s3";
  /** Short-lived presigned GET URL. */
  getViewUrl(key: string, opts: ViewOptions): Promise<string>;
}

export interface LocalAttachmentStorage extends BaseStorage {
  kind: "local";
  /** Absolute path of a stored object (key already validated). */
  filePath(key: string): string;
  /** Write an upload body, refusing more than maxBytes. Returns bytes written. */
  write(key: string, body: ReadableStream<Uint8Array>, maxBytes: number): Promise<number>;
}

export type AttachmentStorage = S3AttachmentStorage | LocalAttachmentStorage;
