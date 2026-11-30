"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { addReviewAction, deleteReviewAction, updateReviewAction } from "@/app/actions/reviews";
import Stars, { Star } from "@/components/ui/Stars";
import { useConfirm } from "@/components/useConfirm";
import { formatDate } from "@/lib/issues-view/format";
import type { RatingSummary, VendorReview } from "@/lib/types";

const WORDS = ["", "Poor", "Fair", "Good", "Great", "Excellent"];

interface Draft {
  rating: number;
  work: string;
  workDate: string;
  issueId: string;
  comment: string;
}

const EMPTY: Draft = { rating: 0, work: "", workDate: "", issueId: "", comment: "" };

/** Tap-to-rate stars (a radio group, so arrow keys work too). */
function StarInput({ value, onChange }: { value: number; onChange: (n: number) => void }) {
  const [hover, setHover] = useState(0);
  const shown = hover || value;
  return (
    <div className="flex items-center gap-3">
      <div role="radiogroup" aria-label="Rating" className="flex" onMouseLeave={() => setHover(0)}>
        {[1, 2, 3, 4, 5].map((n) => (
          <button
            key={n}
            type="button"
            role="radio"
            aria-checked={value === n}
            aria-label={`${n} star${n === 1 ? "" : "s"} — ${WORDS[n]}`}
            onMouseEnter={() => setHover(n)}
            onClick={() => onChange(n)}
            onKeyDown={(e) => {
              if (e.key === "ArrowRight" || e.key === "ArrowUp")
                onChange(Math.min(5, (value || 0) + 1));
              if (e.key === "ArrowLeft" || e.key === "ArrowDown")
                onChange(Math.max(1, (value || 2) - 1));
            }}
            className="rounded p-0.5 transition-transform hover:scale-110"
          >
            <Star size={30} fill={n <= shown ? 1 : 0} />
          </button>
        ))}
      </div>
      <span className="text-sm font-medium text-[var(--muted)]">
        {WORDS[shown] || "Tap to rate"}
      </span>
    </div>
  );
}

function ReviewForm({
  initial,
  tasks,
  onSubmit,
  onCancel,
  submitLabel,
}: {
  initial: Draft;
  tasks: { id: string; title: string }[];
  onSubmit: (d: Draft) => Promise<string | null>;
  onCancel: () => void;
  submitLabel: string;
}) {
  const [d, setD] = useState(initial);
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const set = <K extends keyof Draft>(k: K, v: Draft[K]) => setD((p) => ({ ...p, [k]: v }));

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        if (!d.rating) return setError("Pick a star rating");
        start(async () => setError(await onSubmit(d)));
      }}
      className="space-y-4 rounded-xl border border-[var(--border)] bg-[var(--bg)]/50 p-4"
    >
      <StarInput value={d.rating} onChange={(n) => set("rating", n)} />
      <div className="grid gap-3 sm:grid-cols-[1fr_11rem]">
        <div>
          <label htmlFor="rv-work">What did they do?</label>
          <input
            id="rv-work"
            value={d.work}
            onChange={(e) => set("work", e.target.value)}
            placeholder="e.g. Replaced the water heater"
            className="mt-1 w-full"
          />
        </div>
        <div>
          <label htmlFor="rv-date">When (optional)</label>
          <input
            id="rv-date"
            type="date"
            value={d.workDate}
            onChange={(e) => set("workDate", e.target.value)}
            className="mt-1 w-full"
          />
        </div>
      </div>
      {tasks.length > 0 && (
        <div>
          <label htmlFor="rv-task">Link to a task (optional)</label>
          <select
            id="rv-task"
            value={d.issueId}
            onChange={(e) => set("issueId", e.target.value)}
            className="mt-1 w-full"
          >
            <option value="">Not tracked here</option>
            {tasks.map((t) => (
              <option key={t.id} value={t.id}>
                {t.title}
              </option>
            ))}
          </select>
        </div>
      )}
      <div>
        <label htmlFor="rv-comment">Comments (optional)</label>
        <textarea
          id="rv-comment"
          value={d.comment}
          onChange={(e) => set("comment", e.target.value)}
          rows={3}
          placeholder="Quality, price, timeliness, would you hire them again?"
          className="mt-1 w-full"
        />
      </div>
      {error && (
        <p role="alert" className="text-sm text-[var(--danger)]">
          {error}
        </p>
      )}
      <div className="flex gap-2">
        <button
          type="submit"
          disabled={pending}
          className="rounded-lg bg-[var(--accent)] px-4 py-2 text-sm font-medium text-white hover:opacity-90 disabled:opacity-50"
        >
          {pending ? "Saving…" : submitLabel}
        </button>
        <button type="button" onClick={onCancel} className="px-3 text-sm text-[var(--muted)]">
          Cancel
        </button>
      </div>
    </form>
  );
}

const toInput = (d: Draft) => ({
  rating: d.rating,
  work: d.work || null,
  workDate: d.workDate || null,
  issueId: d.issueId || null,
  comment: d.comment || null,
});

/** Ratings of past work, with an average up top. */
export default function ReviewsSection({
  vendorId,
  vendorName,
  reviews,
  summary,
  tasks,
  meId,
}: {
  vendorId: string;
  vendorName: string;
  reviews: VendorReview[];
  summary: RatingSummary;
  /** Tasks a review can point at (this contractor's first). */
  tasks: { id: string; title: string }[];
  meId: string;
}) {
  const router = useRouter();
  const [adding, setAdding] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const { confirm, dialog } = useConfirm();
  const [, start] = useTransition();

  async function add(d: Draft) {
    const res = await addReviewAction(vendorId, toInput(d));
    if (!res.ok) return res.error;
    setAdding(false);
    router.refresh();
    return null;
  }
  async function edit(id: string, d: Draft) {
    const res = await updateReviewAction(id, toInput(d));
    if (!res.ok) return res.error;
    setEditingId(null);
    router.refresh();
    return null;
  }
  async function remove(id: string) {
    if (!(await confirm("Delete this review?"))) return;
    start(async () => {
      await deleteReviewAction(id);
      router.refresh();
    });
  }

  return (
    <section className="rounded-xl border border-[var(--border)] bg-[var(--surface)] p-5">
      {dialog}
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
        <h2 className="text-sm font-semibold tracking-tight">Ratings &amp; reviews</h2>
        {summary.count > 0 && (
          <span className="flex items-center gap-2 text-sm">
            <Stars value={summary.average ?? 0} />
            <span className="font-semibold">{summary.average?.toFixed(1)}</span>
            <span className="text-[var(--muted)]">
              · {summary.count} review{summary.count === 1 ? "" : "s"}
            </span>
          </span>
        )}
        {!adding && (
          <button
            type="button"
            onClick={() => setAdding(true)}
            className="ml-auto rounded-lg bg-[var(--accent-soft)] px-3 py-1.5 text-sm font-medium text-[var(--accent)] hover:opacity-80"
          >
            ★ Rate their work
          </button>
        )}
      </div>

      {adding && (
        <div className="mt-4">
          <ReviewForm
            initial={EMPTY}
            tasks={tasks}
            onSubmit={add}
            onCancel={() => setAdding(false)}
            submitLabel="Save review"
          />
        </div>
      )}

      {reviews.length === 0 && !adding ? (
        <p className="mt-3 text-sm text-[var(--muted)]">
          No reviews yet. Used {vendorName} before? Rate the work, even if it was before you started
          tracking it here.
        </p>
      ) : (
        <ol className="mt-4 divide-y divide-[var(--border)]">
          {reviews.map((r) =>
            editingId === r.id ? (
              <li key={r.id} className="py-3">
                <ReviewForm
                  initial={{
                    rating: r.rating,
                    work: r.work ?? "",
                    workDate: r.workDate ?? "",
                    issueId: r.issueId ?? "",
                    comment: r.comment ?? "",
                  }}
                  tasks={tasks}
                  onSubmit={(d) => edit(r.id, d)}
                  onCancel={() => setEditingId(null)}
                  submitLabel="Save changes"
                />
              </li>
            ) : (
              <li key={r.id} className="group py-3">
                <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                  <Stars value={r.rating} size={15} />
                  <span className="text-sm font-medium">{r.work ?? WORDS[r.rating]}</span>
                  {r.workDate && (
                    <span className="text-xs text-[var(--muted)]">{formatDate(r.workDate)}</span>
                  )}
                  {r.authorId === meId && (
                    <span className="ml-auto flex gap-3 text-xs md:opacity-0 md:group-focus-within:opacity-100 md:group-hover:opacity-100">
                      <button
                        type="button"
                        onClick={() => setEditingId(r.id)}
                        className="text-[var(--muted)] hover:text-[var(--accent)]"
                      >
                        Edit
                      </button>
                      <button
                        type="button"
                        onClick={() => remove(r.id)}
                        className="text-[var(--muted)] hover:text-[var(--danger)]"
                      >
                        Delete
                      </button>
                    </span>
                  )}
                </div>
                {r.comment && (
                  <p className="mt-1 text-sm leading-relaxed whitespace-pre-wrap">{r.comment}</p>
                )}
                <p className="mt-1 text-xs text-[var(--muted)]">
                  {r.authorName ?? "Someone"}
                  {r.issueId && r.issueTitle && (
                    <>
                      {" · "}
                      <a href={`/issues/${r.issueId}`} className="hover:text-[var(--accent)]">
                        {r.issueTitle}
                      </a>
                    </>
                  )}
                </p>
              </li>
            ),
          )}
        </ol>
      )}
    </section>
  );
}
