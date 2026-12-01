"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { createIssueAction, updateIssueAction } from "@/app/actions/issues";
import {
  ISSUE_STATUSES,
  ISSUE_TYPES,
  PRIORITIES,
  type Issue,
  type IssueStatus,
  type IssueType,
  type Priority,
  type RecurrenceAnchor,
  type Room,
  type User,
  type Vendor,
} from "@/lib/types";
import {
  allowedParentType,
  formValuesToInput,
  initialFormValues,
  parentCandidates,
  type IssueFormValues,
} from "@/lib/issues-view/form";
import { primaryButton, secondaryButton, typeLabel } from "./bits";
import { itemHref } from "@/lib/routes";

export type ParentOption = Pick<Issue, "id" | "type" | "title">;

const fieldset = "rounded-xl border border-[var(--border)] bg-[var(--surface)] p-5";
const checkLabel = "flex items-center gap-2 text-sm !font-normal !normal-case text-[var(--ink)]";

export default function IssueForm({
  issue,
  defaults,
  parents,
  rooms,
  vendors,
  users,
}: {
  issue?: Issue;
  defaults?: { type?: IssueType; parentId?: string };
  /** Every issue that could be a parent (filtered here by the type rules). */
  parents: ParentOption[];
  rooms: Room[];
  vendors: Vendor[];
  users: User[];
}) {
  const router = useRouter();
  const isEdit = !!issue;
  const [v, setV] = useState<IssueFormValues>(() => {
    const init = initialFormValues(issue, defaults);
    // A ?parent= that the type can't sit under (e.g. a subtask under a project) is dropped.
    const ok = parentCandidates(parents, init.type, issue?.id).some((p) => p.id === init.parentId);
    return ok ? init : { ...init, parentId: "" };
  });
  const [error, setError] = useState<string | null>(null);
  const [saving, startSaving] = useTransition();

  const set = <K extends keyof IssueFormValues>(key: K, value: IssueFormValues[K]) =>
    setV((prev) => ({ ...prev, [key]: value }));

  const candidates = parentCandidates(parents, v.type, issue?.id);
  const parentType = allowedParentType(v.type);

  function changeType(type: IssueType) {
    // Drop a parent that the new type can't sit under.
    setV((prev) => ({
      ...prev,
      type,
      parentId: parentCandidates(parents, type, issue?.id).some((p) => p.id === prev.parentId)
        ? prev.parentId
        : "",
    }));
  }

  function submit(e: React.FormEvent) {
    e.preventDefault();
    const parsed = formValuesToInput(v);
    if (!parsed.ok) {
      setError(parsed.error);
      return;
    }
    setError(null);
    startSaving(async () => {
      const res = isEdit
        ? await updateIssueAction(issue.id, parsed.input)
        : await createIssueAction(parsed.input);
      if (!res.ok) {
        setError(res.error);
        return;
      }
      router.push(itemHref(res.data));
      router.refresh();
    });
  }

  return (
    <form onSubmit={submit} className="max-w-3xl space-y-6">
      <fieldset className={fieldset}>
        <legend className="sr-only">Basics</legend>
        <h2 aria-hidden="true" className="mb-4 text-sm font-semibold tracking-tight">
          Basics
        </h2>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
          <div>
            <label htmlFor="type">Type</label>
            <select
              id="type"
              value={v.type}
              onChange={(e) => changeType(e.target.value as IssueType)}
              className="mt-1 w-full"
            >
              {ISSUE_TYPES.map((t) => (
                <option key={t.value} value={t.value}>
                  {t.label}
                </option>
              ))}
            </select>
          </div>
          <div className="sm:col-span-2">
            <label htmlFor="parent">Parent</label>
            <select
              id="parent"
              value={v.parentId}
              onChange={(e) => set("parentId", e.target.value)}
              disabled={!parentType}
              className="mt-1 w-full disabled:opacity-50"
            >
              <option value="">
                {parentType
                  ? v.type === "subtask"
                    ? "Choose a task…"
                    : "— None —"
                  : "Projects are top level"}
              </option>
              {candidates.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.title}
                </option>
              ))}
            </select>
            {parentType && candidates.length === 0 && (
              <p className="mt-1 text-xs text-[var(--muted)]">
                No {typeLabel(parentType).toLowerCase()}s yet.
              </p>
            )}
          </div>
        </div>

        <div className="mt-4">
          <label htmlFor="title">Title</label>
          <input
            id="title"
            value={v.title}
            onChange={(e) => set("title", e.target.value)}
            placeholder="Replace bathroom fan"
            className="mt-1 w-full"
            autoFocus={!isEdit}
          />
        </div>
        <div className="mt-4">
          <label htmlFor="description">Description</label>
          <textarea
            id="description"
            value={v.description}
            onChange={(e) => set("description", e.target.value)}
            rows={4}
            placeholder="What needs doing, measurements, links…"
            className="mt-1 w-full"
          />
        </div>

        <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-3">
          <SelectField
            id="status"
            label="Status"
            value={v.status}
            onChange={(x) => set("status", x as IssueStatus)}
            options={ISSUE_STATUSES}
          />
          <SelectField
            id="priority"
            label="Priority"
            value={v.priority}
            onChange={(x) => set("priority", x as Priority)}
            options={PRIORITIES}
          />
          <SelectField
            id="assignee"
            label="Assignee"
            value={v.assigneeId}
            onChange={(x) =>
              setV((prev) => ({
                ...prev,
                assigneeId: x,
                // Assigning a contractor also makes them the task's contractor if none is set.
                vendorId: !prev.vendorId && vendors.some((vd) => vd.id === x) ? x : prev.vendorId,
              }))
            }
            options={[
              ...users.map((u) => ({ value: u.id, label: u.name })),
              ...vendors.map((vd) => ({ value: vd.id, label: `${vd.name} (contractor)` })),
            ]}
            empty="Unassigned"
          />
          <SelectField
            id="room"
            label="Room"
            value={v.roomId}
            onChange={(x) => set("roomId", x)}
            options={rooms.map((r) => ({ value: r.id, label: r.name }))}
            empty="—"
          />
          <SelectField
            id="vendor"
            label="Contractor"
            value={v.vendorId}
            onChange={(x) => set("vendorId", x)}
            options={vendors.map((x) => ({
              value: x.id,
              label: x.trade ? `${x.name} (${x.trade})` : x.name,
            }))}
            empty="—"
          />
        </div>

        <div className="mt-4">
          <div className="flex items-baseline justify-between">
            <label htmlFor="progress">Progress</label>
            <span className="text-sm font-semibold tabular-nums">{v.progress}%</span>
          </div>
          <input
            id="progress"
            type="range"
            min={0}
            max={100}
            step={5}
            value={v.progress}
            onChange={(e) => {
              const progress = Number(e.target.value);
              // Same rule as the inline slider: moving it off 0 starts the work.
              setV((prev) => ({
                ...prev,
                progress,
                status:
                  progress > 0 && (prev.status === "todo" || prev.status === "backlog")
                    ? "in_progress"
                    : prev.status,
              }));
            }}
            className="progress-range"
            style={{ "--pct": `${v.progress}%` } as React.CSSProperties}
          />
        </div>

        <div className="mt-4 space-y-2">
          <label className={checkLabel}>
            <input
              type="checkbox"
              checked={v.onHold}
              onChange={(e) => set("onHold", e.target.checked)}
              className="h-4 w-4"
            />
            On hold
          </label>
          {v.onHold && (
            <input
              aria-label="Hold reason"
              value={v.onHoldReason}
              onChange={(e) => set("onHoldReason", e.target.value)}
              placeholder="Why? e.g. waiting for spring, waiting on HOA approval"
              className="w-full"
            />
          )}
        </div>
      </fieldset>

      <fieldset className={fieldset}>
        <legend className="sr-only">Scheduling</legend>
        <h2 aria-hidden="true" className="mb-4 text-sm font-semibold tracking-tight">
          Scheduling
        </h2>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
          <InputField
            id="startDate"
            label="Start date"
            type="date"
            value={v.startDate}
            onChange={(x) => set("startDate", x)}
          />
          <InputField
            id="dueDate"
            label="Due date"
            type="date"
            value={v.dueDate}
            onChange={(x) => set("dueDate", x)}
          />
          <InputField
            id="estDurationDays"
            label="Est. duration (days)"
            type="number"
            min="0"
            value={v.estDurationDays}
            onChange={(x) => set("estDurationDays", x)}
          />
        </div>
      </fieldset>

      <fieldset className={fieldset}>
        <legend className="sr-only">Budget</legend>
        <h2 aria-hidden="true" className="mb-4 text-sm font-semibold tracking-tight">
          Budget
        </h2>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
          <InputField
            id="estCost"
            label="Estimate ($)"
            inputMode="decimal"
            value={v.estCost}
            onChange={(x) => set("estCost", x)}
            placeholder="0"
          />
          <InputField
            id="actualCost"
            label="Actual cost ($)"
            inputMode="decimal"
            value={v.actualCost}
            onChange={(x) => set("actualCost", x)}
            placeholder="0"
          />
        </div>
      </fieldset>

      <fieldset className={fieldset}>
        <legend className="sr-only">Recurrence</legend>
        <h2 aria-hidden="true" className="mb-4 text-sm font-semibold tracking-tight">
          Recurrence
        </h2>
        <label className={checkLabel}>
          <input
            type="checkbox"
            checked={v.repeats}
            onChange={(e) => set("repeats", e.target.checked)}
            className="h-4 w-4"
          />
          Repeats (a new copy is created when this one is done)
        </label>
        {v.repeats && (
          <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-3">
            <InputField
              id="recurrenceDays"
              label="Every N days"
              type="number"
              min="1"
              value={v.recurrenceDays}
              onChange={(x) => set("recurrenceDays", x)}
              placeholder="90"
            />
            <div className="sm:col-span-2">
              <SelectField
                id="recurrenceAnchor"
                label="Counted from"
                value={v.recurrenceAnchor}
                onChange={(x) => set("recurrenceAnchor", x as RecurrenceAnchor)}
                options={[
                  { value: "completion", label: "When it's completed" },
                  { value: "due", label: "Its due date" },
                ]}
              />
            </div>
          </div>
        )}
      </fieldset>

      {error && (
        <p role="alert" className="text-sm text-[var(--danger)]">
          {error}
        </p>
      )}

      <div className="flex items-center gap-3">
        <button type="submit" disabled={saving} className={primaryButton}>
          {saving
            ? "Saving..."
            : isEdit
              ? "Save changes"
              : `Create ${typeLabel(v.type).toLowerCase()}`}
        </button>
        <button
          type="button"
          onClick={() => router.push(isEdit ? itemHref(issue) : v.type === "epic" ? "/" : "/tasks")}
          className={secondaryButton}
        >
          Cancel
        </button>
      </div>
    </form>
  );
}

function SelectField({
  id,
  label,
  value,
  onChange,
  options,
  empty,
}: {
  id: string;
  label: string;
  value: string;
  onChange: (v: string) => void;
  options: { value: string; label: string }[];
  /** Label for a leading "no value" option; omit when a value is required. */
  empty?: string;
}) {
  return (
    <div>
      <label htmlFor={id}>{label}</label>
      <select
        id={id}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className="mt-1 w-full"
      >
        {empty != null && <option value="">{empty}</option>}
        {options.map((o) => (
          <option key={o.value} value={o.value}>
            {o.label}
          </option>
        ))}
      </select>
    </div>
  );
}

function InputField({
  id,
  label,
  value,
  onChange,
  ...rest
}: {
  id: string;
  label: string;
  value: string;
  onChange: (v: string) => void;
} & Omit<React.InputHTMLAttributes<HTMLInputElement>, "id" | "value" | "onChange">) {
  return (
    <div>
      <label htmlFor={id}>{label}</label>
      <input
        id={id}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className="mt-1 w-full"
        {...rest}
      />
    </div>
  );
}
