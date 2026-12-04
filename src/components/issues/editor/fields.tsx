"use client";

// Click-to-edit fields for the issue page. Each one saves on its own (blur, Enter, or pick).

import { useState } from "react";
import PriorityIcon from "@/components/PriorityIcon";
import Picker, { Chevron, type PickerOption } from "@/components/ui/Picker";
import { parseSteps, setStepsDone, stepsProgress } from "@/lib/domain/checklist";
import { centsToInput, formatDate, isOverdue, parseDollars } from "@/lib/issues-view/format";
import { PRIORITIES, type Priority } from "@/lib/types";
import { useIssueEditor } from "./IssueEditor";

// ---------------------------------------------------------------------------------------------
// Title & description

export function TitleField() {
  const { issue, save } = useIssueEditor();
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(issue.title);

  function commit() {
    setEditing(false);
    const t = draft.trim();
    if (t && t !== issue.title) save({ title: t });
    else setDraft(issue.title);
  }

  if (editing) {
    return (
      <textarea
        autoFocus
        rows={1}
        value={draft}
        aria-label="Title"
        onChange={(e) => setDraft(e.target.value.replace(/\n/g, ""))}
        onFocus={(e) => e.currentTarget.select()}
        onBlur={commit}
        onKeyDown={(e) => {
          if (e.key === "Enter") {
            e.preventDefault();
            e.currentTarget.blur();
          } else if (e.key === "Escape") {
            setDraft(issue.title);
            setEditing(false);
          }
        }}
        className="-mx-2 field-sizing-content w-[calc(100%+1rem)] resize-none !px-2 !py-0.5 text-2xl font-semibold tracking-tight sm:text-3xl"
      />
    );
  }
  return (
    <h1
      tabIndex={0}
      role="button"
      title="Click to rename"
      onClick={() => {
        setDraft(issue.title);
        setEditing(true);
      }}
      onKeyDown={(e) => e.key === "Enter" && setEditing(true)}
      className="-mx-2 cursor-text rounded-lg px-2 py-0.5 text-2xl font-semibold tracking-tight hover:bg-[var(--surface)] sm:text-3xl"
    >
      {issue.title}
    </h1>
  );
}

export function DescriptionField() {
  const { issue, save } = useIssueEditor();
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(issue.description ?? "");

  function commit() {
    setEditing(false);
    const next = draft.trim() ? draft : null;
    if (next !== (issue.description ?? null)) save({ description: next });
  }

  if (editing) {
    return (
      <div>
        <textarea
          autoFocus
          value={draft}
          aria-label="Description"
          placeholder="What needs doing, measurements, links…"
          onChange={(e) => setDraft(e.target.value)}
          onBlur={commit}
          onKeyDown={(e) => {
            if (e.key === "Escape") {
              setDraft(issue.description ?? "");
              setEditing(false);
            } else if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) {
              e.currentTarget.blur();
            }
          }}
          className="field-sizing-content min-h-28 w-full text-sm leading-relaxed"
        />
        <p className="mt-1 text-xs text-[var(--muted)]">
          Saves when you click away · Esc to cancel
        </p>
      </div>
    );
  }
  const steps = parseSteps(issue.description);
  const stepAt = new Map(steps.map((s) => [s.line, s]));
  const doneCount = steps.filter((s) => s.done).length;

  /** Tick or untick a step; on an item without sub-items, progress follows the ticks. */
  function toggle(index: number, done: boolean) {
    const description = setStepsDone(issue.description ?? "", [index], done);
    const progress = issue.progressFromChildren
      ? undefined
      : (stepsProgress(parseSteps(description)) ?? undefined);
    save({ description, ...(progress !== undefined && { progress }) });
  }

  return (
    <div>
      {steps.length > 0 && (
        <p className="mb-1 text-xs text-[var(--muted)]">
          {doneCount} of {steps.length} steps done
          {!issue.progressFromChildren && " · ticking steps sets progress"}
        </p>
      )}
      <div
        tabIndex={0}
        role="button"
        onClick={() => {
          setDraft(issue.description ?? "");
          setEditing(true);
        }}
        onKeyDown={(e) => e.key === "Enter" && e.target === e.currentTarget && setEditing(true)}
        className="-mx-2 min-h-12 cursor-text rounded-lg px-2 py-1.5 text-sm leading-relaxed whitespace-pre-wrap hover:bg-[var(--bg)]"
      >
        {!issue.description ? (
          <span className="text-[var(--muted)]">Add a description…</span>
        ) : steps.length === 0 ? (
          issue.description
        ) : (
          issue.description.split("\n").map((line, n) => {
            const step = stepAt.get(n);
            if (!step) return <div key={n}>{line || "\u00a0"}</div>;
            return (
              <label
                key={n}
                className="-mx-1 flex cursor-pointer items-start gap-2 rounded px-1 py-0.5 text-sm font-normal text-[var(--ink)] hover:bg-[var(--accent-soft)]"
                onClick={(e) => e.stopPropagation()}
              >
                <input
                  type="checkbox"
                  checked={step.done}
                  onChange={(e) => toggle(step.index, e.target.checked)}
                  onKeyDown={(e) => e.stopPropagation()}
                  className="mt-1 h-4 w-4 shrink-0 accent-[var(--accent)]"
                  aria-label={`Step ${step.index}`}
                />
                <span className={step.done ? "text-[var(--muted)] line-through" : undefined}>
                  <span className="text-[var(--muted)]">{step.index}.</span> {step.text}
                </span>
              </label>
            );
          })
        )}
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------------------------
// Priority (header chip)

const PRIORITY_OPTIONS: PickerOption<Priority>[] = PRIORITIES.map((p) => ({
  value: p.value,
  label: p.label,
  icon: <PriorityIcon priority={p.value} />,
}));

export function PriorityField() {
  const { issue, save } = useIssueEditor();
  const label = PRIORITIES.find((p) => p.value === issue.priority)?.label;
  return (
    <Picker
      value={issue.priority}
      options={PRIORITY_OPTIONS}
      onChange={(priority) => save({ priority })}
      label="Priority"
      className="inline-flex h-10 items-center gap-2 rounded-lg bg-[var(--surface)] px-3 text-sm font-medium ring-1 ring-[var(--border)] ring-inset hover:bg-[var(--bg)]"
    >
      <PriorityIcon priority={issue.priority} />
      {label}
      <Chevron />
    </Picker>
  );
}

// ---------------------------------------------------------------------------------------------
// Property rows (sidebar)

export const NONE = "__none__";

const valueBtn =
  "-mr-2 flex min-h-8 max-w-full items-center gap-1.5 rounded-md px-2 py-1 text-left text-sm hover:bg-[var(--bg)]";

export function PropertyRow({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="flex min-h-11 items-center justify-between gap-3 border-b border-[var(--border)] py-1 last:border-0">
      <dt className="shrink-0 text-xs font-medium text-[var(--muted)]">{label}</dt>
      <dd className="flex min-w-0 flex-1 justify-end">{children}</dd>
    </div>
  );
}

/** A nullable id field (assignee, room, contractor, parent) chosen from a list. */
export function PickProperty({
  label,
  value,
  options,
  noneLabel,
  onChange,
}: {
  label: string;
  value: string | null;
  options: PickerOption<string>[];
  noneLabel: string;
  onChange: (next: string | null) => void;
}) {
  const all = [{ value: NONE, label: noneLabel }, ...options];
  const current = options.find((o) => o.value === value);
  return (
    <Picker
      value={value ?? NONE}
      options={all}
      onChange={(v) => onChange(v === NONE ? null : v)}
      label={label}
      className={valueBtn}
    >
      {current?.icon}
      <span className={`truncate ${current ? "" : "text-[var(--muted)]"}`}>
        {current?.label ?? noneLabel}
      </span>
    </Picker>
  );
}

export function DateProperty({
  label,
  value,
  today,
  warnOverdue,
  onChange,
}: {
  label: string;
  value: string | null;
  today: string;
  warnOverdue?: boolean;
  onChange: (next: string | null) => void;
}) {
  const { issue } = useIssueEditor();
  const overdue = warnOverdue && isOverdue({ dueDate: value, status: issue.status }, today);
  return (
    <span className="-mr-2 flex items-center">
      <span className="relative">
        <span
          className={`pointer-events-none flex min-h-8 items-center rounded-md px-2 text-sm ${
            overdue ? "font-medium text-[var(--danger)]" : value ? "" : "text-[var(--muted)]"
          }`}
        >
          {value ? `${formatDate(value, today)}${overdue ? " · overdue" : ""}` : "Set date"}
        </span>
        {/* The real input sits invisibly on top so the native picker opens on tap/click. */}
        <input
          type="date"
          aria-label={label}
          value={value ?? ""}
          onChange={(e) => onChange(e.target.value || null)}
          onClick={(e) => e.currentTarget.showPicker?.()}
          className="absolute inset-0 cursor-pointer opacity-0"
        />
      </span>
      {value && (
        <button
          type="button"
          aria-label={`Clear ${label.toLowerCase()}`}
          onClick={() => onChange(null)}
          className="rounded px-1 text-[var(--muted)] hover:text-[var(--danger)]"
        >
          ×
        </button>
      )}
    </span>
  );
}

/** Whole number (e.g. days) or dollars, edited in place. */
export function NumberProperty({
  label,
  value,
  kind,
  suffix,
  inputClassName = "w-24 text-right !text-sm",
  onChange,
}: {
  label: string;
  value: number | null;
  kind: "dollars" | "whole";
  suffix?: string;
  inputClassName?: string;
  onChange: (next: number | null) => void;
}) {
  const shown = value == null ? "" : kind === "dollars" ? centsToInput(value) : String(value);
  const [draft, setDraft] = useState(shown);
  const [focused, setFocused] = useState(false);
  const [error, setError] = useState<string | null>(null);
  if (!focused && draft !== shown) setDraft(shown);

  function commit() {
    setFocused(false);
    let next: number | null;
    if (kind === "dollars") {
      const r = parseDollars(draft);
      if (!r.ok) {
        setError(r.error);
        setDraft(shown);
        return;
      }
      next = r.cents;
    } else {
      const t = draft.trim();
      if (t !== "" && !/^\d+$/.test(t)) {
        setError("Whole numbers only");
        setDraft(shown);
        return;
      }
      next = t === "" ? null : Number(t);
    }
    setError(null);
    if (next !== value) onChange(next);
  }

  return (
    <span className="-mr-2 flex items-center gap-1 text-sm" title={error ?? undefined}>
      {kind === "dollars" && <span className="text-[var(--muted)]">$</span>}
      <input
        inputMode={kind === "dollars" ? "decimal" : "numeric"}
        aria-label={label}
        value={draft}
        placeholder="—"
        onFocus={() => setFocused(true)}
        onChange={(e) => setDraft(e.target.value)}
        onBlur={commit}
        onKeyDown={(e) => {
          if (e.key === "Enter") e.currentTarget.blur();
          if (e.key === "Escape") {
            setDraft(shown);
            e.currentTarget.blur();
          }
        }}
        className={`ghost-input ${inputClassName} ${error ? "!border-[var(--danger)]" : ""}`}
      />
      {suffix && <span className="text-[var(--muted)]">{suffix}</span>}
    </span>
  );
}

/** Pill switch. */
export function Toggle({
  checked,
  onChange,
  label,
}: {
  checked: boolean;
  onChange: (next: boolean) => void;
  label: string;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      onClick={() => onChange(!checked)}
      className={`relative h-6 w-10 shrink-0 rounded-full transition-colors ${
        checked ? "bg-[var(--warn)]" : "bg-stone-300"
      }`}
    >
      <span
        className={`absolute top-0.5 left-0.5 h-5 w-5 rounded-full bg-white shadow transition-transform ${
          checked ? "translate-x-4" : ""
        }`}
      />
    </button>
  );
}

/** Free text saved on blur (e.g. on-hold reason). */
export function InlineInput({
  label,
  value,
  placeholder,
  onChange,
}: {
  label: string;
  value: string | null;
  placeholder: string;
  onChange: (next: string | null) => void;
}) {
  const [draft, setDraft] = useState(value ?? "");
  return (
    <input
      aria-label={label}
      value={draft}
      placeholder={placeholder}
      onChange={(e) => setDraft(e.target.value)}
      onBlur={() => {
        const next = draft.trim() || null;
        if (next !== value) onChange(next);
      }}
      onKeyDown={(e) => e.key === "Enter" && e.currentTarget.blur()}
      className="ghost-input w-full !text-sm"
    />
  );
}

export const REPEAT_PRESETS: { days: number; label: string }[] = [
  { days: 7, label: "Every week" },
  { days: 14, label: "Every 2 weeks" },
  { days: 30, label: "Every month" },
  { days: 90, label: "Every 3 months" },
  { days: 182, label: "Every 6 months" },
  { days: 365, label: "Every year" },
];
