"use client";

import { useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { deleteVendorAction } from "@/app/actions/catalog";
import type { Vendor } from "@/lib/types";
import { formatCents } from "@/lib/ui";
import type { VendorStats } from "@/lib/projects-view/catalog";
import type { RatingSummary } from "@/lib/types";
import Stars from "@/components/ui/Stars";
import { telHref } from "@/lib/projects-view/format";
import { useConfirm } from "@/components/useConfirm";
import VendorForm from "./VendorForm";

export type VendorRow = Vendor & VendorStats & { rating?: RatingSummary };

export default function VendorsManager({ initialVendors }: { initialVendors: VendorRow[] }) {
  const router = useRouter();
  const { confirm, dialog: confirmDialog } = useConfirm();
  const [vendors, setVendors] = useState(initialVendors);
  const [editing, setEditing] = useState<VendorRow | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const formRef = useRef<HTMLDivElement>(null);

  function startEdit(v: VendorRow) {
    setEditing(v);
    // Wait a frame so the form re-renders with the vendor before scrolling to it.
    requestAnimationFrame(() =>
      formRef.current?.scrollIntoView({ behavior: "smooth", block: "nearest" }),
    );
  }

  function handleSaved(v: Vendor) {
    setVendors((prev) =>
      prev.some((x) => x.id === v.id)
        ? prev.map((x) => (x.id === v.id ? { ...x, ...v } : x))
        : [...prev, { ...v, openIssues: 0, acceptedCents: null }],
    );
    setEditing(null);
    router.refresh();
  }

  async function handleDelete(v: VendorRow) {
    const extra =
      v.openIssues > 0
        ? ` They'll be unassigned from ${v.openIssues} open task${v.openIssues === 1 ? "" : "s"}, and their quotes deleted.`
        : " Their quotes will be deleted too.";
    if (!(await confirm(`Delete ${v.name}?${extra} This can't be undone.`))) return;
    setError(null);
    setBusyId(v.id);
    try {
      const res = await deleteVendorAction(v.id);
      if (!res.ok) {
        setError(`Couldn't delete ${v.name}: ${res.error}`);
        return;
      }
      setVendors((prev) => prev.filter((x) => x.id !== v.id));
      if (editing?.id === v.id) setEditing(null);
      router.refresh();
    } finally {
      setBusyId(null);
    }
  }

  return (
    <div className="space-y-8">
      {confirmDialog}
      {error && <p className="text-sm text-[var(--danger)]">{error}</p>}
      {vendors.length === 0 ? (
        <div className="rounded-xl border border-dashed border-[var(--border)] py-10 text-center text-sm text-[var(--muted)]">
          No contractors yet. Add the first one below.
        </div>
      ) : (
        <div className="overflow-x-auto rounded-xl border border-[var(--border)] bg-[var(--surface)]">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-[var(--border)] text-left text-xs tracking-wide text-[var(--muted)] uppercase">
                <th className="px-3 py-2">Name</th>
                <th className="px-1.5 py-2">Trade</th>
                <th className="px-1.5 py-2">Rating</th>
                <th className="px-1.5 py-2">Phone</th>
                <th className="px-1.5 py-2">Email</th>
                <th className="px-1.5 py-2 text-right">Open tasks</th>
                <th className="px-1.5 py-2 text-right">Accepted quotes</th>
                <th className="w-20 px-1.5 py-2"></th>
              </tr>
            </thead>
            <tbody>
              {vendors.map((v) => (
                <tr
                  key={v.id}
                  className="border-b border-[var(--border)] last:border-0 hover:bg-[var(--accent-soft)]/40"
                >
                  <td className="px-3 py-2 align-middle">
                    <Link
                      href={`/vendors/${v.id}`}
                      className="font-medium hover:text-[var(--accent)]"
                    >
                      {v.name}
                    </Link>
                    {v.preferredContact && (
                      <div className="text-xs text-[var(--muted)]">
                        Prefers {v.preferredContact === "call" ? "a call" : v.preferredContact}
                      </div>
                    )}
                  </td>
                  <td className="px-1.5 py-2 align-middle text-[var(--muted)]">{v.trade || "—"}</td>
                  <td className="px-1.5 py-2 align-middle whitespace-nowrap">
                    {v.rating && v.rating.count > 0 ? (
                      <Link
                        href={`/vendors/${v.id}#reviews`}
                        className="inline-flex items-center gap-1.5 hover:text-[var(--accent)]"
                        title={`${v.rating.average} from ${v.rating.count} review${v.rating.count === 1 ? "" : "s"}`}
                      >
                        <Stars value={v.rating.average ?? 0} size={14} />
                        <span className="text-xs text-[var(--muted)]">({v.rating.count})</span>
                      </Link>
                    ) : (
                      <Link
                        href={`/vendors/${v.id}#reviews`}
                        className="text-xs text-[var(--muted)] hover:text-[var(--accent)]"
                      >
                        Rate
                      </Link>
                    )}
                  </td>
                  <td className="px-1.5 py-2 align-middle whitespace-nowrap">
                    {v.phone ? (
                      <a href={telHref(v.phone)} className="hover:text-[var(--accent)]">
                        {v.phone}
                      </a>
                    ) : (
                      <span className="text-[var(--muted)]">—</span>
                    )}
                  </td>
                  <td className="px-1.5 py-2 align-middle">
                    {v.email ? (
                      <a href={`mailto:${v.email}`} className="hover:text-[var(--accent)]">
                        {v.email}
                      </a>
                    ) : (
                      <span className="text-[var(--muted)]">—</span>
                    )}
                  </td>
                  <td className="px-1.5 py-2 text-right align-middle">
                    {v.openIssues > 0 ? (
                      <Link
                        href={`/vendors/${v.id}`}
                        className="font-mono hover:text-[var(--accent)]"
                      >
                        {v.openIssues}
                      </Link>
                    ) : (
                      <span className="text-[var(--muted)]">—</span>
                    )}
                  </td>
                  <td className="px-1.5 py-2 text-right align-middle whitespace-nowrap">
                    {formatCents(v.acceptedCents)}
                  </td>
                  <td className="px-1.5 py-2 text-right align-middle whitespace-nowrap">
                    <div className="flex items-center justify-end gap-1">
                      <button
                        type="button"
                        onClick={() => startEdit(v)}
                        title="Edit"
                        aria-label={`Edit ${v.name}`}
                        className="inline-flex h-7 w-7 items-center justify-center rounded-md text-base leading-none text-[var(--muted)] hover:bg-[var(--accent-soft)] hover:text-[var(--accent)]"
                      >
                        ✎
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDelete(v)}
                        disabled={busyId === v.id}
                        title="Delete"
                        aria-label={`Delete ${v.name}`}
                        className="inline-flex h-7 w-7 items-center justify-center rounded-md text-base leading-none text-[var(--muted)] hover:bg-[var(--danger)]/10 hover:text-[var(--danger)] disabled:opacity-40"
                      >
                        ✕
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <div ref={formRef} className="max-w-2xl">
        <VendorForm
          // Remount per vendor so the fields reset to whoever is being edited.
          key={editing?.id ?? "new"}
          vendor={editing}
          onSaved={handleSaved}
          onCancel={editing ? () => setEditing(null) : undefined}
        />
      </div>
    </div>
  );
}
