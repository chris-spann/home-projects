"use client";
// CONTRACT: embedded by the issue detail page as <AttachmentsPanel issueId attachments />.
import { useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import {
  confirmUploadAction,
  createUploadAction,
  deleteAttachmentAction,
} from "@/app/actions/attachments";
import { useConfirm } from "@/components/useConfirm";
import { MAX_UPLOAD_BYTES, isDisplayableImage } from "@/lib/storage/content-types";
import { ATTACHMENT_KINDS, type Attachment, type AttachmentKind } from "@/lib/types";
import { formatBytes, prepareFile, putWithProgress } from "./upload";

const ACCEPT =
  "image/*,.heic,.heif,application/pdf,.pdf,.txt,.csv,.doc,.docx,.xls,.xlsx,.odt,.ods,.zip";

const KIND_LABEL = Object.fromEntries(ATTACHMENT_KINDS.map((k) => [k.value, k.label])) as Record<
  AttachmentKind,
  string
>;

interface UploadJob {
  id: string;
  name: string;
  progress: number; // 0..1
  status: "preparing" | "uploading" | "saving" | "error";
  error?: string;
}

const viewUrl = (a: Attachment) => `/api/attachments/${a.id}`;

function fileBadge(filename: string) {
  const dot = filename.lastIndexOf(".");
  const ext = dot > 0 ? filename.slice(dot + 1, dot + 5) : "";
  return ext || "file";
}

export default function AttachmentsPanel({
  issueId,
  attachments,
}: {
  issueId: string;
  attachments: Attachment[];
}) {
  const router = useRouter();
  const { confirm, dialog } = useConfirm();
  const inputRef = useRef<HTMLInputElement>(null);
  const cameraRef = useRef<HTMLInputElement>(null);
  const [kind, setKind] = useState<AttachmentKind>("photo");
  const [jobs, setJobs] = useState<UploadJob[]>([]);
  const [added, setAdded] = useState<Attachment[]>([]);
  const [removed, setRemoved] = useState<Set<string>>(() => new Set());
  const [error, setError] = useState<string | null>(null);
  const [dragging, setDragging] = useState(false);

  // Props refresh after router.refresh(); local state bridges the gap and avoids flicker.
  const items = useMemo(() => {
    const byId = new Map<string, Attachment>();
    for (const a of [...attachments, ...added]) if (!removed.has(a.id)) byId.set(a.id, a);
    return [...byId.values()].sort((a, b) => a.createdAt.localeCompare(b.createdAt));
  }, [attachments, added, removed]);

  const grouped = useMemo(() => {
    const g: Record<AttachmentKind, Attachment[]> = {
      photo: [],
      before: [],
      after: [],
      receipt: [],
      doc: [],
    };
    for (const a of items) (g[a.kind] ?? g.doc).push(a);
    return g;
  }, [items]);

  const updateJob = (id: string, patch: Partial<UploadJob>) =>
    setJobs((js) => js.map((j) => (j.id === id ? { ...j, ...patch } : j)));

  async function uploadOne(file: File, uploadKind: AttachmentKind, jobId: string) {
    try {
      const prepared = await prepareFile(file);
      if (prepared.blob.size > MAX_UPLOAD_BYTES) {
        throw new Error(`Larger than ${formatBytes(MAX_UPLOAD_BYTES)}`);
      }
      const meta = {
        issueId,
        filename: prepared.filename,
        contentType: prepared.contentType,
        sizeBytes: prepared.blob.size,
        kind: uploadKind,
      };
      updateJob(jobId, { status: "uploading", name: prepared.filename });
      const created = await createUploadAction(meta);
      if (!created.ok) throw new Error(created.error);
      await putWithProgress(created.data.uploadUrl, prepared.blob, prepared.contentType, (p) =>
        updateJob(jobId, { progress: p }),
      );
      updateJob(jobId, { status: "saving", progress: 1 });
      const confirmed = await confirmUploadAction({ ...meta, s3Key: created.data.s3Key });
      if (!confirmed.ok) throw new Error(confirmed.error);
      setAdded((a) => [...a, confirmed.data]);
      setJobs((js) => js.filter((j) => j.id !== jobId));
    } catch (err) {
      updateJob(jobId, {
        status: "error",
        error: err instanceof Error ? err.message : "Upload failed",
      });
    }
  }

  async function handleFiles(fileList: FileList | File[] | null) {
    const files = Array.from(fileList ?? []);
    if (!files.length) return;
    setError(null);
    const uploadKind = kind;
    const newJobs = files.map((f) => ({
      id: crypto.randomUUID(),
      name: f.name,
      progress: 0,
      status: "preparing" as const,
    }));
    setJobs((js) => [...js, ...newJobs]);
    if (inputRef.current) inputRef.current.value = "";
    if (cameraRef.current) cameraRef.current.value = "";
    // One at a time keeps memory down (HEIC conversion is heavy) and is plenty fast here.
    for (let i = 0; i < files.length; i++) await uploadOne(files[i], uploadKind, newJobs[i].id);
    router.refresh();
  }

  async function handleDelete(a: Attachment) {
    if (!(await confirm(`Delete “${a.filename}”? This can't be undone.`))) return;
    setRemoved((s) => new Set(s).add(a.id));
    const res = await deleteAttachmentAction(a.id);
    if (!res.ok) {
      setRemoved((s) => {
        const next = new Set(s);
        next.delete(a.id);
        return next;
      });
      setError(res.error);
      return;
    }
    router.refresh();
  }

  const hasBeforeAfter = grouped.before.length > 0 || grouped.after.length > 0;

  return (
    <div
      className={`space-y-4 rounded-xl transition-colors ${dragging ? "bg-[var(--accent-soft)]/60 outline-2 outline-[var(--accent)] outline-dashed" : ""}`}
      onDragOver={(e) => {
        if (e.dataTransfer.types.includes("Files")) {
          e.preventDefault();
          setDragging(true);
        }
      }}
      onDragLeave={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setDragging(false);
      }}
      onDrop={(e) => {
        e.preventDefault();
        setDragging(false);
        void handleFiles(e.dataTransfer.files);
      }}
    >
      <div className="flex flex-wrap items-end gap-3">
        <div>
          <label htmlFor={`attach-kind-${issueId}`}>Add as</label>
          <select
            id={`attach-kind-${issueId}`}
            value={kind}
            onChange={(e) => setKind(e.target.value as AttachmentKind)}
            className="mt-1"
          >
            {ATTACHMENT_KINDS.map((k) => (
              <option key={k.value} value={k.value}>
                {k.label}
              </option>
            ))}
          </select>
        </div>
        {/* Phones: opens the camera directly. */}
        <input
          ref={cameraRef}
          type="file"
          accept="image/*"
          capture="environment"
          className="hidden"
          onChange={(e) => void handleFiles(e.target.files)}
        />
        <input
          ref={inputRef}
          type="file"
          multiple
          accept={ACCEPT}
          className="hidden"
          onChange={(e) => void handleFiles(e.target.files)}
        />
        <button
          type="button"
          onClick={() => cameraRef.current?.click()}
          className="hidden rounded-lg bg-[var(--accent)] px-3 py-2 text-sm text-white hover:opacity-90 pointer-coarse:inline-flex"
        >
          📷 Take photo
        </button>
        <button
          type="button"
          onClick={() => inputRef.current?.click()}
          className="rounded-lg bg-[var(--accent)] px-3 py-1.5 text-sm text-white hover:opacity-90 pointer-coarse:border pointer-coarse:border-[var(--accent)] pointer-coarse:bg-[var(--surface)] pointer-coarse:py-2 pointer-coarse:text-[var(--accent)]"
        >
          <span className="pointer-coarse:hidden">Upload files…</span>
          <span className="hidden pointer-coarse:inline">Choose photos / files</span>
        </button>
        <span className="pb-1.5 text-xs text-[var(--muted)] pointer-coarse:hidden">
          or drop them here · up to {formatBytes(MAX_UPLOAD_BYTES)} each
        </span>
      </div>

      {error && <p className="text-sm text-[var(--danger)]">{error}</p>}

      {jobs.length > 0 && (
        <ul className="space-y-2">
          {jobs.map((j) => (
            <li
              key={j.id}
              className="rounded-lg border border-[var(--border)] bg-[var(--surface)] px-3 py-2 text-sm"
            >
              <div className="flex items-center justify-between gap-3">
                <span className="truncate">{j.name}</span>
                {j.status === "error" ? (
                  <button
                    type="button"
                    onClick={() => setJobs((js) => js.filter((x) => x.id !== j.id))}
                    className="text-xs text-[var(--muted)] hover:text-[var(--ink)]"
                  >
                    Dismiss
                  </button>
                ) : (
                  <span className="shrink-0 text-xs text-[var(--muted)]">
                    {j.status === "preparing"
                      ? "Preparing…"
                      : j.status === "saving"
                        ? "Saving…"
                        : `${Math.round(j.progress * 100)}%`}
                  </span>
                )}
              </div>
              {j.status === "error" ? (
                <p className="mt-1 text-xs text-[var(--danger)]">{j.error}</p>
              ) : (
                <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-[var(--bg)]">
                  <div
                    className="h-full rounded-full bg-[var(--accent)] transition-[width]"
                    style={{ width: `${Math.max(3, j.progress * 100)}%` }}
                  />
                </div>
              )}
            </li>
          ))}
        </ul>
      )}

      {items.length === 0 && jobs.length === 0 && (
        <p className="text-sm text-[var(--muted)]">
          No attachments yet. Add photos, receipts, quotes or manuals.
        </p>
      )}

      {hasBeforeAfter && (
        <section>
          <h3 className="eyebrow mb-2">Before &amp; after</h3>
          <div className="grid grid-cols-2 gap-3">
            {(["before", "after"] as const).map((k) => (
              <div key={k} className="rounded-xl border border-[var(--border)] p-2">
                <p className="mb-2 text-xs font-semibold text-[var(--muted)]">{KIND_LABEL[k]}</p>
                {grouped[k].length ? (
                  <MediaGrid items={grouped[k]} onDelete={handleDelete} columns="grid-cols-2" />
                ) : (
                  <p className="py-6 text-center text-xs text-[var(--muted)]">
                    No {KIND_LABEL[k].toLowerCase()} photos yet
                  </p>
                )}
              </div>
            ))}
          </div>
        </section>
      )}

      {grouped.photo.length > 0 && (
        <section>
          <h3 className="eyebrow mb-2">Photos</h3>
          <MediaGrid items={grouped.photo} onDelete={handleDelete} />
        </section>
      )}

      {grouped.receipt.length > 0 && (
        <section>
          <h3 className="eyebrow mb-2">Receipts</h3>
          <MediaGrid items={grouped.receipt} onDelete={handleDelete} />
        </section>
      )}

      {grouped.doc.length > 0 && (
        <section>
          <h3 className="eyebrow mb-2">Documents</h3>
          <FileList items={grouped.doc} onDelete={handleDelete} />
        </section>
      )}

      {dialog}
    </div>
  );
}

/** Thumbnails for displayable images; anything else falls through to a file row. */
function MediaGrid({
  items,
  onDelete,
  columns = "grid-cols-3 sm:grid-cols-4 md:grid-cols-5",
}: {
  items: Attachment[];
  onDelete: (a: Attachment) => void;
  columns?: string;
}) {
  const images = items.filter((a) => isDisplayableImage(a.contentType));
  const others = items.filter((a) => !isDisplayableImage(a.contentType));
  return (
    <div className="space-y-2">
      {images.length > 0 && (
        <div className={`grid gap-2 ${columns}`}>
          {images.map((a) => (
            <div
              key={a.id}
              className="group relative aspect-square overflow-hidden rounded-lg border border-[var(--border)] bg-[var(--bg)]"
            >
              <a href={viewUrl(a)} target="_blank" rel="noopener" title={a.filename}>
                {/* eslint-disable-next-line @next/next/no-img-element -- auth-gated redirect to a presigned URL; next/image can't optimise it */}
                <img
                  src={viewUrl(a)}
                  alt={a.filename}
                  loading="lazy"
                  className="h-full w-full object-cover"
                />
              </a>
              <DeleteButton
                onClick={() => onDelete(a)}
                className="absolute top-1 right-1 opacity-0 group-hover:opacity-100 focus:opacity-100"
              />
            </div>
          ))}
        </div>
      )}
      {others.length > 0 && <FileList items={others} onDelete={onDelete} />}
    </div>
  );
}

function FileList({ items, onDelete }: { items: Attachment[]; onDelete: (a: Attachment) => void }) {
  return (
    <ul className="divide-y divide-[var(--border)] rounded-xl border border-[var(--border)] bg-[var(--surface)]">
      {items.map((a) => (
        <li key={a.id} className="flex items-center gap-3 px-3 py-2 text-sm">
          <span
            aria-hidden="true"
            className="w-10 shrink-0 rounded bg-[var(--bg)] py-0.5 text-center font-mono text-[0.6rem] font-bold text-[var(--muted)] uppercase"
          >
            {fileBadge(a.filename)}
          </span>
          <a
            href={viewUrl(a)}
            target="_blank"
            rel="noopener"
            className="min-w-0 flex-1 truncate hover:text-[var(--accent)]"
          >
            {a.filename}
          </a>
          <span className="shrink-0 text-xs text-[var(--muted)]">{formatBytes(a.sizeBytes)}</span>
          <a
            href={`${viewUrl(a)}?download=1`}
            className="shrink-0 text-xs text-[var(--muted)] hover:text-[var(--ink)]"
          >
            Download
          </a>
          <DeleteButton onClick={() => onDelete(a)} />
        </li>
      ))}
    </ul>
  );
}

function DeleteButton({ onClick, className = "" }: { onClick: () => void; className?: string }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label="Delete attachment"
      title="Delete"
      className={`rounded-md bg-[var(--surface)]/90 px-1.5 py-0.5 text-xs text-[var(--muted)] shadow-sm hover:text-[var(--danger)] ${className}`}
    >
      ✕
    </button>
  );
}
