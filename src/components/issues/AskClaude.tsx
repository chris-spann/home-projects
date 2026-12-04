"use client";

// "Ask Claude": a button in the item header that opens a side panel (full screen on phones) for
// chatting with Claude about this project, task or subtask. The thread is saved on the item and
// shared by the household; Claude sees the item, its project and their current state each time.

import { useEffect, useRef, useState } from "react";
import Markdown, { type Components } from "react-markdown";
import { parseChatEvents } from "@/lib/ai/events";
import { formatTimestamp } from "@/lib/issues-view/format";
import type { ChatMessage, ChatSource, IssueType } from "@/lib/types";

const SUGGESTIONS: Record<IssueType, string[]> = {
  epic: [
    "What should we work on next?",
    "What's overdue or blocked, and why?",
    "Are we on track for budget?",
  ],
  task: [
    "Which step am I on, and how do I do it?",
    "What tools and materials do I need?",
    "What could go wrong, and how do I avoid it?",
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

function Bubble({ message }: { message: ChatMessage }) {
  if (message.role === "user") {
    return (
      <div className="flex flex-col items-end">
        <p className="mb-1 text-xs text-[var(--muted)]">
          {message.authorName ?? "Someone"} ·{" "}
          <time dateTime={message.createdAt}>{formatTimestamp(message.createdAt)}</time>
        </p>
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
        <Sources sources={message.sources} />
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
  const dialog = useRef<HTMLDialogElement>(null);
  const scroller = useRef<HTMLDivElement>(null);
  const input = useRef<HTMLTextAreaElement>(null);
  const [messages, setMessages] = useState(initialMessages);
  const [draft, setDraft] = useState("");
  const [streaming, setStreaming] = useState<string | null>(null);
  const [status, setStatus] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const busy = streaming !== null;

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

  async function ask(question: string) {
    const q = question.trim();
    if (!q || busy) return;
    setError(null);
    setDraft("");
    setStreaming("");
    setStatus("Reading the project…");
    let gotReply = false;
    let saved = false;
    try {
      const res = await fetch(`/api/issues/${issueId}/chat`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ question: q }),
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
              setMessages((m) => [...m, e.message]);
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
      if (!saved) setDraft(q); // the question wasn't saved: keep the text to try again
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
                  description, the whole project&apos;s progress, notes, history, quotes and photos,
                  and can search the web. The conversation is saved here for everyone in the
                  household.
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
              <Bubble key={m.id} message={m} />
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
            <div className="flex items-end gap-2">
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
                placeholder="Ask about this…"
                aria-label="Your question"
                className="min-h-10 flex-1 resize-none text-base sm:text-sm"
              />
              <button
                type="submit"
                disabled={busy || !draft.trim()}
                className="h-10 rounded-lg bg-[var(--accent)] px-4 text-sm font-medium text-white hover:opacity-90 disabled:opacity-50"
              >
                {busy ? "…" : "Send"}
              </button>
            </div>
          </form>
        </div>
      </dialog>
    </>
  );
}
