"use client";

import { useState } from "react";
import { SECTION_COLORS } from "@/lib/ui";
import { normalizeHex } from "@/lib/projects-view/format";

/** Swatches from SECTION_COLORS, a native picker and a hex field for anything else. */
export default function ColorPicker({
  value,
  onChange,
  idPrefix,
  disabled,
}: {
  value: string | null;
  onChange: (color: string | null) => void;
  idPrefix: string;
  disabled?: boolean;
}) {
  const [draft, setDraft] = useState<string | null>(null);
  const current = value ? value.toLowerCase() : null;
  const isPreset = current != null && SECTION_COLORS.includes(current);
  const hexText = draft ?? current ?? "";
  const draftInvalid = draft != null && draft.trim() !== "" && normalizeHex(draft) == null;

  function commitDraft() {
    if (draft == null) return;
    if (draft.trim() === "") onChange(null);
    else {
      const hex = normalizeHex(draft);
      if (hex) onChange(hex);
    }
    setDraft(null);
  }

  return (
    <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="Colour">
      <button
        type="button"
        disabled={disabled}
        onClick={() => onChange(null)}
        aria-pressed={current == null}
        title="No colour"
        className={`h-6 w-6 rounded-md border border-dashed border-[var(--muted)] bg-[var(--surface)] text-[10px] text-[var(--muted)] ${
          current == null ? "ring-2 ring-[var(--ink)] ring-offset-1" : ""
        }`}
      >
        <span aria-hidden="true">∅</span>
      </button>
      {SECTION_COLORS.map((c) => (
        <button
          key={c}
          type="button"
          disabled={disabled}
          onClick={() => onChange(c)}
          aria-pressed={current === c}
          aria-label={`Colour ${c}`}
          title={c}
          className={`h-6 w-6 rounded-md ${current === c ? "ring-2 ring-[var(--ink)] ring-offset-1" : ""}`}
          style={{ background: c }}
        />
      ))}
      <span
        className={`ml-1 inline-flex items-center rounded-md ${
          current != null && !isPreset ? "ring-2 ring-[var(--ink)] ring-offset-1" : ""
        }`}
      >
        <input
          type="color"
          id={`${idPrefix}-picker`}
          disabled={disabled}
          aria-label="Custom colour"
          title="Pick a custom colour"
          value={current && current.length === 7 ? current : "#3a6b52"}
          onChange={(e) => onChange(e.target.value.toLowerCase())}
          className="!h-6 !w-8 cursor-pointer !rounded-md !border-0 !p-0"
        />
      </span>
      <input
        id={`${idPrefix}-hex`}
        disabled={disabled}
        aria-label="Hex colour"
        aria-invalid={draftInvalid}
        placeholder="#hex"
        value={hexText}
        onChange={(e) => setDraft(e.target.value)}
        onBlur={commitDraft}
        onKeyDown={(e) => {
          if (e.key === "Enter") {
            e.preventDefault();
            commitDraft();
          }
        }}
        className={`!w-24 font-mono !text-xs ${draftInvalid ? "!border-[var(--danger)]" : ""}`}
      />
    </div>
  );
}
