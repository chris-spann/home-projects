"use client";

import { useOptimistic, useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { addQuoteAction, deleteQuoteAction, updateQuoteAction } from "@/app/actions/catalog";
import type { Quote, QuoteStatus, Vendor } from "@/lib/types";
import { SECTION_COLORS, formatCents } from "@/lib/ui";
import { useConfirm } from "@/components/useConfirm";
import { formatDate, parseDollars } from "@/lib/issues-view/format";
import { Card, SectionHeader, iconButton, smallPrimaryButton } from "./bits";

const QUOTE_STATUSES: { value: QuoteStatus; label: string }[] = [
  { value: "pending", label: "Pending" },
  { value: "accepted", label: "Accepted" },
  { value: "rejected", label: "Rejected" },
];

const QUOTE_STATUS_COLOR: Record<QuoteStatus, string> = {
  pending: "bg-sky-100 text-sky-700",
  accepted: "bg-emerald-100 text-emerald-700",
  rejected: "bg-stone-200 text-stone-500 line-through",
};

export default function QuotesSection({
  issueId,
  quotes,
  vendors,
}: {
  issueId: string;
  quotes: Quote[];
  vendors: Vendor[];
}) {
  const router = useRouter();
  const { confirm, dialog } = useConfirm();
  const [, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [optimistic, patchOptimistic] = useOptimistic(
    quotes,
    (state, p: { id: string; status?: QuoteStatus; removed?: boolean }) =>
      p.removed
        ? state.filter((q) => q.id !== p.id)
        : state.map((q) => (q.id === p.id && p.status ? { ...q, status: p.status } : q)),
  );

  function setStatus(q: Quote, status: QuoteStatus) {
    setError(null);
    startTransition(async () => {
      patchOptimistic({ id: q.id, status });
      const res = await updateQuoteAction(q.id, { status });
      if (!res.ok) setError(res.error);
      else router.refresh();
    });
  }

  async function remove(q: Quote) {
    if (!(await confirm(`Delete the ${formatCents(q.amountCents)} quote from ${q.vendorName}?`)))
      return;
    setError(null);
    startTransition(async () => {
      patchOptimistic({ id: q.id, removed: true });
      const res = await deleteQuoteAction(q.id);
      if (!res.ok) setError(res.error);
      else router.refresh();
    });
  }

  return (
    <Card>
      {dialog}
      <SectionHeader
        title="Quotes"
        color={SECTION_COLORS[5]}
        count={optimistic.length || undefined}
      />
      {optimistic.length === 0 ? (
        <p className="text-sm text-[var(--muted)]">No quotes yet.</p>
      ) : (
        <div className="overflow-x-auto rounded-xl border border-[var(--border)]">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-[var(--border)] text-left text-xs tracking-wide text-[var(--muted)] uppercase">
                <th className="px-2 py-2">Contractor</th>
                <th className="px-2 py-2 text-right">Amount</th>
                <th className="px-2 py-2">Status</th>
                <th className="px-2 py-2">Notes</th>
                <th className="w-8 px-2 py-2"></th>
              </tr>
            </thead>
            <tbody>
              {optimistic.map((q) => (
                <tr
                  key={q.id}
                  className={`border-b border-[var(--border)] last:border-0 ${
                    q.status === "rejected" ? "text-[var(--muted)] opacity-60" : ""
                  } ${q.status === "accepted" ? "bg-emerald-50" : ""}`}
                >
                  <td className="px-2 py-2 align-middle">
                    <Link
                      href={`/vendors/${q.vendorId}`}
                      className="font-medium hover:text-[var(--accent)]"
                    >
                      {q.vendorName}
                    </Link>
                    <div className="eyebrow">{formatDate(q.createdAt)}</div>
                  </td>
                  <td className="px-2 py-2 text-right align-middle whitespace-nowrap">
                    {formatCents(q.amountCents)}
                  </td>
                  <td className="px-2 py-2 align-middle">
                    <select
                      aria-label={`Status of quote from ${q.vendorName}`}
                      value={q.status}
                      onChange={(e) => setStatus(q, e.target.value as QuoteStatus)}
                      className={`rounded-full border-0 !px-2 !py-1 !text-xs font-medium ${QUOTE_STATUS_COLOR[q.status]}`}
                    >
                      {QUOTE_STATUSES.map((s) => (
                        <option key={s.value} value={s.value}>
                          {s.label}
                        </option>
                      ))}
                    </select>
                  </td>
                  <td className="px-2 py-2 align-middle text-[var(--muted)]">{q.notes || "—"}</td>
                  <td className="px-2 py-2 text-right align-middle">
                    <button
                      type="button"
                      onClick={() => remove(q)}
                      title="Delete quote"
                      aria-label={`Delete quote from ${q.vendorName}`}
                      className={iconButton}
                    >
                      ✕
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      <p className="mt-2 text-xs text-[var(--muted)]">
        Accepting a quote sets this issue&apos;s contractor (and its estimate, if empty).
      </p>
      {error && <p className="mt-2 text-sm text-[var(--danger)]">{error}</p>}
      <AddQuoteForm issueId={issueId} vendors={vendors} />
    </Card>
  );
}

function AddQuoteForm({ issueId, vendors }: { issueId: string; vendors: Vendor[] }) {
  const router = useRouter();
  const [vendorId, setVendorId] = useState("");
  const [amount, setAmount] = useState("");
  const [notes, setNotes] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  if (vendors.length === 0) {
    return (
      <p className="mt-4 text-sm text-[var(--muted)]">
        <Link href="/vendors" className="text-[var(--accent)] underline">
          Add a contractor
        </Link>{" "}
        to record quotes.
      </p>
    );
  }

  function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!vendorId) return setError("Choose a contractor");
    const parsed = parseDollars(amount);
    if (!parsed.ok) return setError(parsed.error);
    if (parsed.cents == null) return setError("Enter the quoted amount");
    const amountCents = parsed.cents;
    setError(null);
    startTransition(async () => {
      const res = await addQuoteAction({
        issueId,
        vendorId,
        amountCents,
        notes: notes.trim() || null,
      });
      if (!res.ok) {
        setError(res.error);
        return;
      }
      setVendorId("");
      setAmount("");
      setNotes("");
      router.refresh();
    });
  }

  return (
    <form
      onSubmit={submit}
      className="mt-4 rounded-lg border border-dashed border-[var(--border)] p-3"
    >
      <div className="flex flex-wrap items-end gap-2">
        <div>
          <label htmlFor="quote-vendor">Contractor</label>
          <select
            id="quote-vendor"
            value={vendorId}
            onChange={(e) => setVendorId(e.target.value)}
            className="mt-1 text-sm"
          >
            <option value="">Choose…</option>
            {vendors.map((v) => (
              <option key={v.id} value={v.id}>
                {v.name}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label htmlFor="quote-amount">Amount ($)</label>
          <input
            id="quote-amount"
            inputMode="decimal"
            value={amount}
            onChange={(e) => setAmount(e.target.value)}
            placeholder="1,200"
            className="mt-1 w-28 text-sm"
          />
        </div>
        <div className="min-w-40 flex-1">
          <label htmlFor="quote-notes">Notes</label>
          <input
            id="quote-notes"
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            placeholder="Includes materials, 2-week lead time…"
            className="mt-1 w-full text-sm"
          />
        </div>
        <button type="submit" disabled={pending} className={smallPrimaryButton}>
          {pending ? "Adding…" : "+ Add quote"}
        </button>
      </div>
      {error && <p className="mt-2 text-sm text-[var(--danger)]">{error}</p>}
    </form>
  );
}
