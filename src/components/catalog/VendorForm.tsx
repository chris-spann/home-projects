"use client";

import { useState } from "react";
import { createVendorAction, updateVendorAction } from "@/app/actions/catalog";
import { CONTACT_METHODS, type ContactMethod, type Vendor } from "@/lib/types";
import { blankToNull } from "@/lib/projects-view/format";

type Draft = Record<Exclude<keyof Vendor, "id">, string>;

const toDraft = (v?: Vendor | null): Draft => ({
  name: v?.name ?? "",
  trade: v?.trade ?? "",
  phone: v?.phone ?? "",
  email: v?.email ?? "",
  website: v?.website ?? "",
  notes: v?.notes ?? "",
  preferredContact: v?.preferredContact ?? "",
});

/** Which saved detail each method needs, so the form can nudge when it's missing. */
const NEEDS: Record<ContactMethod, { field: "phone" | "email" | "website"; label: string }> = {
  call: { field: "phone", label: "phone number" },
  text: { field: "phone", label: "phone number" },
  email: { field: "email", label: "email" },
  website: { field: "website", label: "website" },
};

/** Create (no `vendor`) or edit form for a contractor. */
export default function VendorForm({
  vendor,
  onSaved,
  onCancel,
}: {
  vendor?: Vendor | null;
  onSaved: (vendor: Vendor) => void;
  onCancel?: () => void;
}) {
  const [draft, setDraft] = useState<Draft>(() => toDraft(vendor));
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const editing = !!vendor;
  const idp = editing ? `vendor-${vendor.id}` : "vendor-new";

  const set =
    (field: keyof Draft) =>
    (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>) =>
      setDraft((d) => ({ ...d, [field]: e.target.value }));

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    if (!draft.name.trim()) {
      setError("Give the contractor a name");
      return;
    }
    const input: Omit<Vendor, "id"> = {
      name: draft.name.trim(),
      trade: blankToNull(draft.trade),
      phone: blankToNull(draft.phone),
      email: blankToNull(draft.email),
      website: blankToNull(draft.website),
      notes: blankToNull(draft.notes),
      preferredContact: (draft.preferredContact || null) as ContactMethod | null,
    };
    setSaving(true);
    try {
      const res = editing
        ? await updateVendorAction(vendor.id, input)
        : await createVendorAction(input);
      if (!res.ok) {
        setError(res.error);
        return;
      }
      if (!editing) setDraft(toDraft());
      onSaved(res.data);
    } finally {
      setSaving(false);
    }
  }

  return (
    <form
      onSubmit={handleSubmit}
      className="space-y-4 rounded-xl border border-[var(--border)] bg-[var(--surface)] p-4"
    >
      <h2 className="text-sm font-medium">
        {editing ? `Edit ${vendor.name}` : "Add a contractor"}
      </h2>
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <div>
          <label htmlFor={`${idp}-name`}>Name</label>
          <input
            id={`${idp}-name`}
            value={draft.name}
            onChange={set("name")}
            placeholder="Ace Plumbing"
            className="mt-1 w-full"
          />
        </div>
        <div>
          <label htmlFor={`${idp}-trade`}>Trade</label>
          <input
            id={`${idp}-trade`}
            value={draft.trade}
            onChange={set("trade")}
            placeholder="Plumber"
            className="mt-1 w-full"
          />
        </div>
        <div>
          <label htmlFor={`${idp}-phone`}>Phone</label>
          <input
            id={`${idp}-phone`}
            type="tel"
            value={draft.phone}
            onChange={set("phone")}
            placeholder="(555) 123-4567"
            className="mt-1 w-full"
          />
        </div>
        <div>
          <label htmlFor={`${idp}-email`}>Email</label>
          <input
            id={`${idp}-email`}
            type="email"
            value={draft.email}
            onChange={set("email")}
            placeholder="office@aceplumbing.com"
            className="mt-1 w-full"
          />
        </div>
        <div>
          <label htmlFor={`${idp}-website`}>Website</label>
          <input
            id={`${idp}-website`}
            value={draft.website}
            onChange={set("website")}
            placeholder="aceplumbing.com"
            className="mt-1 w-full"
          />
        </div>
        <div>
          <label htmlFor={`${idp}-contact`}>Preferred contact</label>
          <select
            id={`${idp}-contact`}
            value={draft.preferredContact}
            onChange={set("preferredContact")}
            className="mt-1 w-full"
          >
            <option value="">No preference</option>
            {CONTACT_METHODS.map((m) => (
              <option key={m.value} value={m.value}>
                {m.label}
              </option>
            ))}
          </select>
          {draft.preferredContact &&
            !draft[NEEDS[draft.preferredContact as ContactMethod].field].trim() && (
              <p className="mt-1 text-xs text-[var(--muted)]">
                Add their {NEEDS[draft.preferredContact as ContactMethod].label} too.
              </p>
            )}
        </div>
        <div className="sm:col-span-2">
          <label htmlFor={`${idp}-notes`}>Contractor&apos;s notes</label>
          <textarea
            id={`${idp}-notes`}
            value={draft.notes}
            onChange={set("notes")}
            rows={3}
            placeholder="Licensed, did the water heater in 2025, ask for Sam"
            className="mt-1 w-full"
          />
        </div>
      </div>
      {error && <p className="text-sm text-[var(--danger)]">{error}</p>}
      <div className="flex items-center gap-2">
        <button
          type="submit"
          disabled={saving}
          className="rounded-lg bg-[var(--accent)] px-4 py-2 text-sm text-white hover:opacity-90 disabled:opacity-50"
        >
          {saving ? "Saving..." : editing ? "Save changes" : "Add contractor"}
        </button>
        {onCancel && (
          <button
            type="button"
            onClick={onCancel}
            className="rounded-lg border border-[var(--border)] px-4 py-2 text-sm hover:bg-[var(--bg)]"
          >
            Cancel
          </button>
        )}
      </div>
    </form>
  );
}
