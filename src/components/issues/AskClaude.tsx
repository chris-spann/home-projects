"use client";

// "Ask Claude": a button in the item header that opens a side panel (full screen on phones) for
// chatting with Claude about this project, task or subtask. The thread is saved on the item and
// shared by the household; Claude sees the item, its project and their current state each time.
// People can attach photos to a question (they're also saved to the item), save an answer as a
// note, and apply or dismiss the changes Claude suggests.

import { useEffect, useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import Markdown, { type Components } from "react-markdown";
import { confirmUploadAction, createUploadAction } from "@/app/actions/attachments";
import {
  applyChatProposalAction,
  dismissChatProposalAction,
  saveAnswerAsNoteAction,
} from "@/app/actions/chat";
import { prepareFile, putWithProgress } from "@/components/attachments/upload";
import { parseChatEvents } from "@/lib/ai/events";
import { describeChange } from "@/lib/ai/tools";
import { formatTimestamp } from "@/lib/issues-view/format";
import { MAX_UPLOAD_BYTES } from "@/lib/storage/content-types";
import type { ChatMessage, ChatProposal, ChatSource, IssueType } from "@/lib/types";

/** Photos one question can carry (matches the server's limit). */
const MAX_PHOTOS = 4;

const SUGGESTIONS: Record<IssueType, string[]> = {
  epic: [
    "What should we work on next?",
    "What's overdue or blocked, and why?",
    "Are we on track for budget?",
  ],
  task: [
    "Which step am I on, and how do I do it?",
    "What tools and materials do I need?",
    "Break this into subtasks I can track.",
  ],
  subtask: [
    "Walk me through this step by step.",
    "What tools and materials do I need?",
    "How do I check it's done right?",
  ],
};

const md: Components = {
  p: (props) => <p className="my-2 first:mt-0 last:mb-0" {...props} />,
  ul: (props) => <ul className="my-2 list-disc space-y-1 pl-5" {...props} />,
  ol: (props) => <ol className="my-2 list-decimal space-y-1 pl-5" {...props} />,
  h1: (props) => <p className="mt-3 mb-1 font-semibold" {...props} />,
  h2: (props) => <p className="mt-3 mb-1 font-semibold" {...props} />,
  h3: (props) => <p className="mt-3 mb-1 font-semibold" {...props} />,
  a: (props) => (
    <a
      className="text-[var(--accent)] underline underline-offset-2"
      target="_blank"
      rel="noopener noreferrer"
      {...props}
    />
  ),
  code: (props) => <code className="rounded bg-[var(--bg)] px-1 text-[0.85em]" {...props} />,
};

const photoUrl = (id: string) => `/api/attachments/${id}`;

function hostOf(url: string): string {
  try {
    return new URL(url).hostname.replace(/^www\./, "");
  } catch {
    return url;
  }
}

function Sources({ sources }: { sources: ChatSource[] }) {
  if (!sources.length) return null;
  return (
    <div className="mt-3 border-t border-[var(--border)] pt-2">
      <p className="eyebrow mb-1">Sources</p>
      <ol className="space-y-1 text-xs">
        {sources.map((s, n) => (
          <li key={s.url} className="flex gap-1.5">
            <span className="text-[var(--muted)]">{n + 1}.</span>
            <a
              href={s.url}
              target="_blank"
              rel="noopener noreferrer"
              className="min-w-0 truncate text-[var(--accent)] hover:underline"
              title={s.url}
            >
              {s.title || hostOf(s.url)}
              <span className="text-[var(--muted)]"> · {hostOf(s.url)}</span>
            </a>
          </li>
        ))}
      </ol>
    </div>
  );
}

function ProposalCard({
  messageId,
  proposal,
  childType,
  onChange,
}: {
  messageId: string;
  proposal: ChatProposal;
  childType: "task" | "subtask";
  onChange: (m: ChatMessage) => void;
}) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const { title, lines } = describeChange(proposal, childType);

  function act(apply: boolean) {
    setError(null);
    start(async () => {
      const res = apply
        ? await applyChatProposalAction(messageId, proposal.id)
        : await dismissChatProposalAction(messageId, proposal.id);
      if (!res.ok) return setError(res.error);
      onChange(res.data);
      if (apply) router.refresh(); // show the change on the page behind the panel
    });
  }

  const resolved = proposal.status !== "pending";
  return (
    <div
      className={`mt-3 rounded-xl border p-3 ${
        resolved
          ? "border-[var(--border)] bg-[var(--bg)]"
          : "border-[var(--accent)]/40 bg-[var(--accent-soft)]/50"
      }`}
    >
      <p className="eyebrow mb-1">Suggested change</p>
      <p className="font-medium">{title}</p>
      {lines.length > 0 && (
        <ul className="mt-1 list-disc space-y-0.5 pl-5 text-[0.85rem] whitespace-pre-wrap">
          {lines.map((l, i) => (
            <li key={i}>{l}</li>
          ))}
        </ul>
      )}
      {proposal.why && <p className="mt-1 text-xs text-[var(--muted)]">{proposal.why}</p>}
      {resolved ? (
        <p className="mt-2 text-xs text-[var(--muted)]">
          {proposal.status === "applied" ? "✓ Applied" : "Dismissed"}
          {proposal.resolvedByName && ` by ${proposal.resolvedByName}`}
        </p>
      ) : (
        <div className="mt-2 flex gap-2">
          <button
            type="button"
            disabled={pending}
            onClick={() => act(true)}
            className="rounded-lg bg-[var(--accent)] px-3 py-1.5 text-sm text-white hover:opacity-90 disabled:opacity-50"
          >
            {pending ? "…" : "Apply"}
          </button>
          <button
            type="button"
            disabled={pending}
            onClick={() => act(false)}
            className="rounded-lg px-3 py-1.5 text-sm text-[var(--muted)] hover:bg-[var(--surface)] disabled:opacity-50"
          >
            Dismiss
          </button>
        </div>
      )}
      {error && <p className="mt-1 text-xs text-[var(--danger)]">{error}</p>}
    </div>
  );
}

function SaveAsNote({ messageId }: { messageId: string }) {
  const router = useRouter();
  const [state, setState] = useState<"idle" | "saving" | "saved" | string>("idle");
  return (
    <button
      type="button"
      disabled={state === "saving" || state === "saved"}
      onClick={async () => {
        setState("saving");
        const res = await saveAnswerAsNoteAction(messageId);
        setState(res.ok ? "saved" : res.error);
        if (res.ok) router.refresh();
      }}
      className="text-xs text-[var(--muted)] hover:text-[var(--accent)] disabled:hover:text-[var(--muted)]"
    >
      {state === "idle"
        ? "Save as note"
        : state === "saving"
          ? "Saving…"
          : state === "saved"
            ? "✓ Saved to notes"
            : state}
    </button>
  );
}

function Bubble({
  message,
  childType,
  onChange,
}: {
  message: ChatMessage;
  childType: "task" | "subtask";
  onChange: (m: ChatMessage) => void;
}) {
  if (message.role === "user") {
    return (
      <div className="flex flex-col items-end">
        <p className="mb-1 text-xs text-[var(--muted)]">
          {message.authorName ?? "Someone"} ·{" "}
          <time dateTime={message.createdAt}>{formatTimestamp(message.createdAt)}</time>
        </p>
        {message.attachmentIds.length > 0 && (
          <div className="mb-1 flex flex-wrap justify-end gap-1.5">
            {message.attachmentIds.map((id) => (
              <a key={id} href={photoUrl(id)} target="_blank" rel="noopener noreferrer">
                {/* eslint-disable-next-line @next/next/no-img-element -- served by our own route */}
                <img
                  src={photoUrl(id)}
                  alt="Attached photo"
                  className="h-20 w-20 rounded-lg border border-[var(--border)] object-cover"
                />
              </a>
            ))}
          </div>
        )}
        <div className="max-w-[85%] rounded-2xl rounded-tr-sm bg-[var(--accent)] px-3.5 py-2 text-sm whitespace-pre-wrap text-white">
          {message.body}
        </div>
      </div>
    );
  }
  return (
    <div>
      <p className="mb-1 text-xs text-[var(--muted)]">Claude</p>
      <div className="rounded-2xl rounded-tl-sm border border-[var(--border)] bg-[var(--surface)] px-3.5 py-2.5 text-sm leading-relaxed">
        <Markdown components={md}>{message.body}</Markdown>
        {message.proposals.map((p) => (
          <ProposalCard
            key={p.id}
            messageId={message.id}
            proposal={p}
            childType={childType}
            onChange={onChange}
          />
        ))}
        <Sources sources={message.sources} />
      </div>
      <div className="mt-1 pl-1">
        <SaveAsNote messageId={message.id} />
      </div>
    </div>
  );
}

function SparkIcon({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 20 20" aria-hidden="true" className={className} fill="currentColor">
      <path d="M10 1.5c.4 3.9 2.6 6.1 6.5 6.5-3.9.4-6.1 2.6-6.5 6.5-.4-3.9-2.6-6.1-6.5-6.5 3.9-.4 6.1-2.6 6.5-6.5Zm5.5 11c.2 1.9 1.1 2.8 3 3-1.9.2-2.8 1.1-3 3-.2-1.9-1.1-2.8-3-3 1.9-.2 2.8-1.1 3-3Z" />
    </svg>
  );
}

interface PendingPhoto {
  key: string;
  preview: string;
  /** Set once uploaded and saved on the item. */
  id: string | null;
  error: string | null;
}

export default function AskClaude({
  issueId,
  issueType,
  issueTitle,
  initialMessages,
}: {
  issueId: string;
  issueType: IssueType;
  issueTitle: string;
  initialMessages: ChatMessage[];
}) {
  const router = useRouter();
  const dialog = useRef<HTMLDialogElement>(null);
  const scroller = useRef<HTMLDivElement>(null);
  const input = useRef<HTMLTextAreaElement>(null);
  const fileInput = useRef<HTMLInputElement>(null);
  const [messages, setMessages] = useState(initialMessages);
  const [draft, setDraft] = useState("");
  const [photos, setPhotos] = useState<PendingPhoto[]>([]);
  const [streaming, setStreaming] = useState<string | null>(null);
  const [status, setStatus] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const busy = streaming !== null;
  const uploading = photos.some((p) => !p.id && !p.error);
  const childType = issueType === "epic" ? "task" : "subtask";

  // Follow new text as it arrives.
  useEffect(() => {
    const el = scroller.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [messages, streaming, status]);

  function open() {
    dialog.current?.showModal();
    requestAnimationFrame(() => {
      const el = scroller.current;
      if (el) el.scrollTop = el.scrollHeight;
      // Don't pop the keyboard up on phones just for opening the panel.
      if (window.matchMedia("(pointer: fine)").matches) input.current?.focus();
    });
  }

  const replaceMessage = (m: ChatMessage) =>
    setMessages((list) => list.map((x) => (x.id === m.id ? m : x)));

  /** Uploads a photo to the item (shrunk first, like any upload) to attach to the question. */
  async function addPhoto(file: File) {
    const key = crypto.randomUUID();
    const preview = URL.createObjectURL(file);
    setPhotos((ps) => [...ps, { key, preview, id: null, error: null }]);
    const update = (patch: Partial<PendingPhoto>) =>
      setPhotos((ps) => ps.map((p) => (p.key === key ? { ...p, ...patch } : p)));
    try {
      const prepared = await prepareFile(file);
      if (!prepared.contentType.startsWith("image/")) throw new Error("Not a photo");
      if (prepared.blob.size > MAX_UPLOAD_BYTES) throw new Error("Too large");
      const meta = {
        issueId,
        filename: prepared.filename,
        contentType: prepared.contentType,
        sizeBytes: prepared.blob.size,
        kind: "photo" as const,
      };
      const created = await createUploadAction(meta);
      if (!created.ok) throw new Error(created.error);
      await putWithProgress(created.data.uploadUrl, prepared.blob, prepared.contentType, () => {});
      const confirmed = await confirmUploadAction({ ...meta, s3Key: created.data.s3Key });
      if (!confirmed.ok) throw new Error(confirmed.error);
      update({ id: confirmed.data.id });
    } catch (err) {
      update({ error: err instanceof Error ? err.message : "Upload failed" });
    }
  }

  function removePhoto(key: string) {
    setPhotos((ps) => {
      const gone = ps.find((p) => p.key === key);
      if (gone) URL.revokeObjectURL(gone.preview);
      return ps.filter((p) => p.key !== key);
    });
  }

  async function ask(question: string) {
    const q = question.trim();
    if (!q || busy || uploading) return;
    const sent = photos;
    const photoIds = sent.flatMap((p) => (p.id ? [p.id] : []));
    setError(null);
    setDraft("");
    setPhotos([]);
    setStreaming("");
    setStatus("Reading the project…");
    let gotReply = false;
    let saved = false;
    try {
      const res = await fetch(`/api/issues/${issueId}/chat`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ question: q, photoIds }),
      });
      if (!res.ok || !res.body) {
        const body = (await res.json().catch(() => null)) as { error?: string } | null;
        throw new Error(body?.error ?? `Request failed (${res.status})`);
      }
      const reader = res.body.pipeThrough(new TextDecoderStream()).getReader();
      let buffer = "";
      for (;;) {
        const { value, done } = await reader.read();
        if (done) break;
        const parsed = parseChatEvents(buffer + value);
        buffer = parsed.rest;
        for (const e of parsed.events) {
          switch (e.type) {
            case "question":
              saved = true;
              sent.forEach((p) => URL.revokeObjectURL(p.preview));
              setMessages((m) => [...m, e.message]);
              if (photoIds.length) router.refresh(); // the photos now show on the item
              break;
            case "status":
              setStatus(e.text);
              break;
            case "text":
              setStatus(null);
              setStreaming((s) => (s ?? "") + e.text);
              break;
            case "reply":
              gotReply = true;
              setMessages((m) => [...m, e.message]);
              break;
            case "error":
              setError(e.error);
              break;
          }
        }
      }
      if (!gotReply) setError((err) => err ?? "The answer was interrupted. Try asking again.");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Couldn't reach the server.");
      if (!saved) {
        // The question wasn't saved: keep the text and photos to try again.
        setDraft(q);
        setPhotos(sent);
      }
    } finally {
      setStreaming(null);
      setStatus(null);
    }
  }

  return (
    <>
      <button
        type="button"
        onClick={open}
        className="inline-flex h-10 items-center gap-1.5 rounded-lg bg-[var(--accent-soft)] px-3 text-sm font-medium text-[var(--accent)] ring-1 ring-transparent ring-inset hover:ring-[var(--accent)]"
      >
        <SparkIcon className="h-4 w-4" />
        Ask Claude
        {messages.length > 0 && (
          <span className="text-xs font-normal opacity-70">
            · {messages.filter((m) => m.role === "user").length}
          </span>
        )}
      </button>

      <dialog
        ref={dialog}
        aria-label="Ask Claude"
        className="m-0 ml-auto h-dvh max-h-none w-full max-w-none bg-[var(--bg)] p-0 text-[var(--ink)] shadow-2xl backdrop:bg-black/30 sm:max-w-md sm:border-l sm:border-[var(--border)]"
        onClick={(e) => {
          if (e.target === dialog.current) dialog.current?.close(); // backdrop click
        }}
      >
        <div className="flex h-full flex-col">
          <header className="flex items-start gap-3 border-b border-[var(--border)] bg-[var(--surface)] px-4 py-3">
            <SparkIcon className="mt-1 h-5 w-5 shrink-0 text-[var(--accent)]" />
            <div className="min-w-0 flex-1">
              <h2 className="font-semibold">Ask Claude</h2>
              <p className="truncate text-xs text-[var(--muted)]">About “{issueTitle}”</p>
            </div>
            <button
              type="button"
              onClick={() => dialog.current?.close()}
              className="-mr-1 rounded-lg p-2 text-[var(--muted)] hover:bg-[var(--bg)] hover:text-[var(--ink)]"
              aria-label="Close"
            >
              <svg
                viewBox="0 0 20 20"
                aria-hidden="true"
                className="h-5 w-5"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.8"
                strokeLinecap="round"
              >
                <path d="M5 5l10 10M15 5 5 15" />
              </svg>
            </button>
          </header>

          <div ref={scroller} className="flex-1 space-y-4 overflow-y-auto px-4 py-4">
            {messages.length === 0 && !busy && (
              <div className="space-y-3 pt-2">
                <p className="text-sm text-[var(--muted)]">
                  Claude can see this {issueType === "epic" ? "project" : issueType}, its
                  description and checklist, the whole project&apos;s progress, notes, history,
                  quotes and your house profile. It can look at the item&apos;s photos when it needs
                  to, search the web, and suggest changes for you to apply. The conversation is
                  saved here for everyone in the household.
                </p>
                <div className="flex flex-col items-start gap-2">
                  {SUGGESTIONS[issueType].map((s) => (
                    <button
                      key={s}
                      type="button"
                      onClick={() => ask(s)}
                      className="rounded-full border border-[var(--border)] bg-[var(--surface)] px-3 py-1.5 text-left text-sm hover:border-[var(--accent)] hover:text-[var(--accent)]"
                    >
                      {s}
                    </button>
                  ))}
                </div>
              </div>
            )}
            {messages.map((m) => (
              <Bubble key={m.id} message={m} childType={childType} onChange={replaceMessage} />
            ))}
            {busy && (
              <div>
                <p className="mb-1 text-xs text-[var(--muted)]">Claude</p>
                <div className="rounded-2xl rounded-tl-sm border border-[var(--border)] bg-[var(--surface)] px-3.5 py-2.5 text-sm leading-relaxed">
                  {streaming ? <Markdown components={md}>{streaming}</Markdown> : null}
                  {status && (
                    <p className={`animate-pulse text-[var(--muted)] ${streaming ? "mt-2" : ""}`}>
                      {status}
                    </p>
                  )}
                  {!streaming && !status && <p className="animate-pulse text-[var(--muted)]">…</p>}
                </div>
              </div>
            )}
            {error && (
              <p
                role="alert"
                className="rounded-lg bg-red-50 px-3 py-2 text-sm text-[var(--danger)]"
              >
                {error}
              </p>
            )}
          </div>

          <form
            className="border-t border-[var(--border)] bg-[var(--surface)] p-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]"
            onSubmit={(e) => {
              e.preventDefault();
              ask(draft);
            }}
          >
            {photos.length > 0 && (
              <div className="mb-2 flex flex-wrap gap-2">
                {photos.map((p) => (
                  <div key={p.key} className="relative">
                    {/* eslint-disable-next-line @next/next/no-img-element -- a local preview */}
                    <img
                      src={p.preview}
                      alt="Photo to attach"
                      className={`h-16 w-16 rounded-lg border object-cover ${
                        p.error ? "border-[var(--danger)] opacity-50" : "border-[var(--border)]"
                      } ${!p.id && !p.error ? "animate-pulse" : ""}`}
                      title={p.error ?? (p.id ? "Ready" : "Uploading…")}
                    />
                    <button
                      type="button"
                      onClick={() => removePhoto(p.key)}
                      className="absolute -top-1.5 -right-1.5 flex h-5 w-5 items-center justify-center rounded-full bg-[var(--ink)] text-xs text-white"
                      aria-label="Don't attach this photo"
                    >
                      ×
                    </button>
                  </div>
                ))}
              </div>
            )}
            <div className="flex items-end gap-2">
              <input
                ref={fileInput}
                type="file"
                accept="image/*,.heic,.heif"
                multiple
                hidden
                onChange={(e) => {
                  const files = [...(e.target.files ?? [])].slice(0, MAX_PHOTOS - photos.length);
                  files.forEach((f) => void addPhoto(f));
                  e.target.value = "";
                }}
              />
              <button
                type="button"
                onClick={() => fileInput.current?.click()}
                disabled={busy || photos.length >= MAX_PHOTOS}
                className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg text-[var(--muted)] hover:bg-[var(--bg)] hover:text-[var(--accent)] disabled:opacity-40"
                aria-label="Attach a photo"
                title="Attach a photo (it's also saved to this item's photos)"
              >
                <svg
                  viewBox="0 0 20 20"
                  aria-hidden="true"
                  className="h-5 w-5"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="1.6"
                  strokeLinejoin="round"
                >
                  <path d="M2.5 6.5a1.5 1.5 0 0 1 1.5-1.5h2l1.5-2h5L14 5h2a1.5 1.5 0 0 1 1.5 1.5v8A1.5 1.5 0 0 1 16 16H4a1.5 1.5 0 0 1-1.5-1.5v-8Z" />
                  <circle cx="10" cy="10.5" r="3" />
                </svg>
              </button>
              <textarea
                ref={input}
                value={draft}
                onChange={(e) => setDraft(e.target.value)}
                onKeyDown={(e) => {
                  // Enter sends on a keyboard; Shift+Enter (and phones' return key) add a line.
                  if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
                    if (window.matchMedia("(pointer: fine)").matches) {
                      e.preventDefault();
                      ask(draft);
                    }
                  }
                }}
                rows={Math.min(6, Math.max(1, draft.split("\n").length))}
                maxLength={8000}
                placeholder={photos.length ? "What should Claude look at?" : "Ask about this…"}
                aria-label="Your question"
                className="min-h-10 flex-1 resize-none text-base sm:text-sm"
              />
              <button
                type="submit"
                disabled={busy || uploading || !draft.trim()}
                className="h-10 rounded-lg bg-[var(--accent)] px-4 text-sm font-medium text-white hover:opacity-90 disabled:opacity-50"
              >
                {busy ? "…" : uploading ? "Uploading…" : "Send"}
              </button>
            </div>
          </form>
        </div>
      </dialog>
    </>
  );
}
