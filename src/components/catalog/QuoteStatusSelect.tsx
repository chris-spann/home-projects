"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { updateQuoteAction } from "@/app/actions/catalog";
import type { QuoteStatus } from "@/lib/types";

export const QUOTE_STATUSES: { value: QuoteStatus; label: string }[] = [
  { value: "pending", label: "Pending" },
  { value: "accepted", label: "Accepted" },
  { value: "rejected", label: "Rejected" },
];

export const QUOTE_STATUS_COLOR: Record<QuoteStatus, string> = {
  pending: "bg-amber-100 text-amber-800",
  accepted: "bg-emerald-100 text-emerald-700",
  rejected: "bg-stone-200 text-stone-500 line-through",
};

/** Inline accept / reject for a quote row. */
export default function QuoteStatusSelect({ id, status }: { id: string; status: QuoteStatus }) {
  const router = useRouter();
  const [value, setValue] = useState(status);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  function change(next: QuoteStatus) {
    const prev = value;
    setValue(next);
    setError(null);
    startTransition(async () => {
      const res = await updateQuoteAction(id, { status: next });
      if (!res.ok) {
        setValue(prev);
        setError(res.error);
        return;
      }
      router.refresh();
    });
  }

  return (
    <div>
      <select
        value={value}
        disabled={pending}
        aria-label="Quote status"
        onChange={(e) => change(e.target.value as QuoteStatus)}
        className={`rounded-full border-0 !px-2 !py-1 !text-xs font-medium disabled:opacity-60 ${QUOTE_STATUS_COLOR[value]}`}
      >
        {QUOTE_STATUSES.map((s) => (
          <option key={s.value} value={s.value}>
            {s.label}
          </option>
        ))}
      </select>
      {error && <p className="mt-1 text-xs text-[var(--danger)]">{error}</p>}
    </div>
  );
}
