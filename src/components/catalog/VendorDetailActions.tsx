"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { deleteVendorAction } from "@/app/actions/catalog";
import type { Vendor } from "@/lib/types";
import { useConfirm } from "@/components/useConfirm";
import VendorForm from "./VendorForm";

/** Edit / delete controls for the vendor detail page. */
export default function VendorDetailActions({ vendor }: { vendor: Vendor }) {
  const router = useRouter();
  const { confirm, dialog: confirmDialog } = useConfirm();
  const [editing, setEditing] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleDelete() {
    if (
      !(await confirm(
        `Delete ${vendor.name}? Their quotes will be deleted and they'll be unassigned from any issues. This can't be undone.`,
      ))
    )
      return;
    setError(null);
    setBusy(true);
    const res = await deleteVendorAction(vendor.id);
    if (!res.ok) {
      setError(res.error);
      setBusy(false);
      return;
    }
    router.push("/vendors");
    router.refresh();
  }

  return (
    <div className="space-y-4">
      {confirmDialog}
      <div className="flex items-center gap-2">
        <button
          type="button"
          onClick={() => setEditing((v) => !v)}
          className="rounded-lg border border-[var(--border)] bg-[var(--surface)] px-3 py-1.5 text-sm hover:bg-[var(--bg)]"
        >
          {editing ? "Close editor" : "Edit"}
        </button>
        <button
          type="button"
          onClick={handleDelete}
          disabled={busy}
          className="rounded-lg border border-[var(--border)] bg-[var(--surface)] px-3 py-1.5 text-sm text-[var(--danger)] hover:bg-[var(--danger)]/10 disabled:opacity-50"
        >
          Delete
        </button>
      </div>
      {error && <p className="text-sm text-[var(--danger)]">{error}</p>}
      {editing && (
        <VendorForm
          vendor={vendor}
          onSaved={() => {
            setEditing(false);
            router.refresh();
          }}
          onCancel={() => setEditing(false)}
        />
      )}
    </div>
  );
}
