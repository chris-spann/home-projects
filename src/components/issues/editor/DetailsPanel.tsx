"use client";

import Picker, { type PickerOption } from "@/components/ui/Picker";
import { parentCandidates } from "@/lib/issues-view/form";
import { ISSUE_TYPES, type IssueType, type Room, type User, type Vendor } from "@/lib/types";
import LocalTime from "../LocalTime";
import { useIssueEditor } from "./IssueEditor";
import {
  DateProperty,
  InlineInput,
  NONE,
  NumberProperty,
  PickProperty,
  PropertyRow,
  REPEAT_PRESETS,
  Toggle,
} from "./fields";

export interface ParentOption {
  id: string;
  type: IssueType;
  title: string;
}

function Avatar({ name }: { name: string }) {
  return (
    <span className="flex h-5 w-5 items-center justify-center rounded-full bg-[var(--accent-soft)] text-[10px] font-semibold text-[var(--accent)]">
      {name.trim().charAt(0).toUpperCase()}
    </span>
  );
}

function Wrench() {
  return (
    <svg
      viewBox="0 0 20 20"
      className="h-4 w-4 text-[var(--muted)]"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.7"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="M12.5 3.5a4 4 0 0 0-4.9 5.2L3 13.3V17h3.7l4.6-4.6a4 4 0 0 0 5.2-4.9l-2.4 2.4-2.6-.7-.7-2.6z" />
    </svg>
  );
}

function Dot({ color }: { color: string | null }) {
  return <span className="h-2.5 w-2.5 rounded-full" style={{ background: color ?? "#a8a29e" }} />;
}

const valueBtn =
  "-mr-2 flex min-h-8 items-center gap-1.5 rounded-md px-2 py-1 text-left text-sm hover:bg-[var(--bg)]";

/** The editable property list beside (or, on phones, under) the progress card. */
export default function DetailsPanel({
  rooms,
  vendors,
  users,
  parents,
  today,
}: {
  rooms: Room[];
  vendors: Vendor[];
  users: User[];
  parents: ParentOption[];
  today: string;
}) {
  const { issue, save } = useIssueEditor();
  const parentChoices = parentCandidates(parents, issue.type, issue.id);
  const parentLabel = issue.type === "subtask" ? "Parent task" : "Project";

  const repeatOptions: PickerOption<string>[] = [
    { value: NONE, label: "Doesn't repeat" },
    ...REPEAT_PRESETS.map((p) => ({ value: String(p.days), label: p.label })),
  ];
  if (
    issue.recurrenceDays != null &&
    !REPEAT_PRESETS.some((p) => p.days === issue.recurrenceDays)
  ) {
    repeatOptions.push({
      value: String(issue.recurrenceDays),
      label: `Every ${issue.recurrenceDays} days`,
    });
  }
  const repeatLabel =
    repeatOptions.find((o) => o.value === String(issue.recurrenceDays ?? NONE))?.label ??
    "Doesn't repeat";

  return (
    <section className="rounded-xl border border-[var(--border)] bg-[var(--surface)] px-5 py-3">
      <h2 className="mb-1 text-sm font-semibold tracking-tight">Details</h2>
      <dl>
        <PropertyRow label="Assignee">
          <PickProperty
            label="Assignee"
            value={issue.assigneeId}
            noneLabel="Unassigned"
            options={[
              ...users.map((u) => ({
                value: u.id,
                label: u.name,
                icon: <Avatar name={u.name} />,
              })),
              ...vendors.map((v) => ({
                value: v.id,
                label: v.name,
                hint: v.trade ?? "Contractor",
                icon: <Wrench />,
              })),
            ]}
            onChange={(assigneeId) => {
              const isVendor = vendors.some((v) => v.id === assigneeId);
              // Assigning a contractor also makes them the task's contractor if none is set.
              save(
                isVendor && !issue.vendorId ? { assigneeId, vendorId: assigneeId } : { assigneeId },
              );
            }}
          />
        </PropertyRow>
        <PropertyRow label="Due">
          <DateProperty
            label="Due date"
            value={issue.dueDate}
            today={today}
            warnOverdue
            onChange={(dueDate) => save({ dueDate })}
          />
        </PropertyRow>
        <PropertyRow label="Start">
          <DateProperty
            label="Start date"
            value={issue.startDate}
            today={today}
            onChange={(startDate) => save({ startDate })}
          />
        </PropertyRow>
        <PropertyRow label="Room">
          <PickProperty
            label="Room"
            value={issue.roomId}
            noneLabel="No room"
            options={rooms.map((r) => ({
              value: r.id,
              label: r.name,
              icon: <Dot color={r.color} />,
            }))}
            onChange={(roomId) => save({ roomId })}
          />
        </PropertyRow>
        <PropertyRow label="Contractor">
          <PickProperty
            label="Contractor"
            value={issue.vendorId}
            noneLabel="None"
            options={vendors.map((v) => ({
              value: v.id,
              label: v.name,
              hint: v.trade ?? undefined,
            }))}
            onChange={(vendorId) => save({ vendorId })}
          />
        </PropertyRow>
        {issue.type !== "epic" && (
          <PropertyRow label={parentLabel}>
            <PickProperty
              label={parentLabel}
              value={issue.parentId}
              noneLabel="None"
              options={parentChoices.map((p) => ({ value: p.id, label: p.title }))}
              onChange={(parentId) => save({ parentId })}
            />
          </PropertyRow>
        )}
        <PropertyRow label="Kind">
          <Picker
            value={issue.type}
            options={ISSUE_TYPES}
            label="Kind"
            className={valueBtn}
            onChange={(type) => {
              // Drop a parent that can't hold the new kind (e.g. task → project).
              const keep = parentCandidates(parents, type, issue.id).some(
                (p) => p.id === issue.parentId,
              );
              save(keep ? { type } : { type, parentId: null });
            }}
          >
            {ISSUE_TYPES.find((t) => t.value === issue.type)?.label}
          </Picker>
        </PropertyRow>
        <PropertyRow label="Takes">
          <NumberProperty
            label="Estimated duration in days"
            kind="whole"
            suffix="days"
            inputClassName="w-14 text-right !text-sm"
            value={issue.estDurationDays}
            onChange={(estDurationDays) => save({ estDurationDays })}
          />
        </PropertyRow>
        <PropertyRow label="Repeats">
          <Picker
            value={issue.recurrenceDays != null ? String(issue.recurrenceDays) : NONE}
            options={repeatOptions}
            label="Repeats"
            className={valueBtn}
            onChange={(v) =>
              save(
                v === NONE
                  ? { recurrenceDays: null, recurrenceAnchor: null }
                  : {
                      recurrenceDays: Number(v),
                      recurrenceAnchor: issue.recurrenceAnchor ?? "completion",
                    },
              )
            }
          >
            <span className={issue.recurrenceDays == null ? "text-[var(--muted)]" : ""}>
              {repeatLabel}
            </span>
          </Picker>
        </PropertyRow>
        {issue.recurrenceDays != null && (
          <PropertyRow label="Counted from">
            <Picker
              value={issue.recurrenceAnchor ?? "completion"}
              options={[
                { value: "completion", label: "When it's done" },
                { value: "due", label: "The due date" },
              ]}
              label="Repeat counted from"
              className={valueBtn}
              onChange={(recurrenceAnchor) => save({ recurrenceAnchor })}
            >
              {issue.recurrenceAnchor === "due" ? "The due date" : "When it's done"}
            </Picker>
          </PropertyRow>
        )}
        <PropertyRow label="On hold">
          <Toggle
            label="On hold"
            checked={issue.onHold}
            onChange={(onHold) => save(onHold ? { onHold } : { onHold, onHoldReason: null })}
          />
        </PropertyRow>
        {issue.onHold && (
          <div className="border-b border-[var(--border)] pb-2 last:border-0">
            <InlineInput
              key={issue.onHoldReason ?? ""}
              label="Why it's on hold"
              value={issue.onHoldReason}
              placeholder="Why? (waiting on parts, weather…)"
              onChange={(onHoldReason) => save({ onHoldReason })}
            />
          </div>
        )}
      </dl>
      <p className="mt-2 border-t border-[var(--border)] pt-2 text-[11px] leading-relaxed text-[var(--muted)]">
        Created <LocalTime iso={issue.createdAt} />
        <br />
        Updated <LocalTime iso={issue.updatedAt} />
      </p>
    </section>
  );
}
