// IssueForm state <-> IssueInput, plus the type/parent hierarchy rules.
import type {
  Issue,
  IssueInput,
  IssueStatus,
  IssueType,
  Priority,
  RecurrenceAnchor,
} from "@/lib/types";
import { centsToInput, parseDollars } from "./format";

/** Projects (epics) are top level; tasks sit under a project; subtasks under a task. */
export function allowedParentType(type: IssueType): IssueType | null {
  return type === "task" ? "epic" : type === "subtask" ? "task" : null;
}

/** The type a "+ Add" under an issue of this type should create. */
export function childTypeFor(type: IssueType): IssueType | null {
  return type === "epic" ? "task" : type === "task" ? "subtask" : null;
}

/** Issues that may be the parent of an issue of `type` (never itself). */
export function parentCandidates<T extends Pick<Issue, "id" | "type">>(
  issues: T[],
  type: IssueType,
  selfId?: string,
): T[] {
  const want = allowedParentType(type);
  if (!want) return [];
  return issues.filter((i) => i.type === want && i.id !== selfId);
}

/** Every field as the string/boolean an input holds. */
export interface IssueFormValues {
  type: IssueType;
  title: string;
  description: string;
  parentId: string;
  status: IssueStatus;
  /** 0–100 */
  progress: number;
  priority: Priority;
  roomId: string;
  vendorId: string;
  assigneeId: string;
  startDate: string;
  dueDate: string;
  estCost: string;
  actualCost: string;
  estDurationDays: string;
  onHold: boolean;
  onHoldReason: string;
  repeats: boolean;
  recurrenceDays: string;
  recurrenceAnchor: RecurrenceAnchor;
}

export function initialFormValues(
  issue?: Issue | null,
  defaults: { type?: IssueType; parentId?: string } = {},
): IssueFormValues {
  return {
    type: issue?.type ?? defaults.type ?? "task",
    title: issue?.title ?? "",
    description: issue?.description ?? "",
    parentId: issue?.parentId ?? defaults.parentId ?? "",
    status: issue?.status ?? "todo",
    progress: issue?.status === "done" ? 100 : (issue?.progress ?? 0),
    priority: issue?.priority ?? "medium",
    roomId: issue?.roomId ?? "",
    vendorId: issue?.vendorId ?? "",
    assigneeId: issue?.assigneeId ?? "",
    startDate: issue?.startDate ?? "",
    dueDate: issue?.dueDate ?? "",
    estCost: centsToInput(issue?.estCostCents),
    actualCost: centsToInput(issue?.actualCostCents),
    estDurationDays: issue?.estDurationDays?.toString() ?? "",
    onHold: issue?.onHold ?? false,
    onHoldReason: issue?.onHoldReason ?? "",
    repeats: issue?.recurrenceDays != null,
    recurrenceDays: issue?.recurrenceDays?.toString() ?? "",
    recurrenceAnchor: issue?.recurrenceAnchor ?? "completion",
  };
}

function parseWhole(text: string, label: string, min: number): number | null | string {
  const t = text.trim();
  if (t === "") return null;
  if (!/^\d+$/.test(t) || Number(t) < min)
    return `${label} must be a whole number of at least ${min}`;
  return Number(t);
}

/**
 * Validates and converts form values to an IssueInput. Every optional field is sent
 * (null = cleared) so the same payload works as an IssuePatch when editing.
 */
export function formValuesToInput(
  v: IssueFormValues,
): { ok: true; input: IssueInput } | { ok: false; error: string } {
  const title = v.title.trim();
  if (!title) return { ok: false, error: "Title is required" };

  const parentType = allowedParentType(v.type);
  const parentId = parentType ? v.parentId || null : null;
  if (v.type === "subtask" && !parentId) {
    return { ok: false, error: "A subtask needs a parent task" };
  }

  if (v.startDate && v.dueDate && v.startDate > v.dueDate) {
    return { ok: false, error: "Start date is after the due date" };
  }

  const est = parseDollars(v.estCost);
  if (!est.ok) return { ok: false, error: `Estimate: ${est.error}` };
  const actual = parseDollars(v.actualCost);
  if (!actual.ok) return { ok: false, error: `Actual cost: ${actual.error}` };

  const duration = parseWhole(v.estDurationDays, "Duration", 0);
  if (typeof duration === "string") return { ok: false, error: duration };

  let recurrenceDays: number | null = null;
  if (v.repeats) {
    const days = parseWhole(v.recurrenceDays, "Repeat interval", 1);
    if (typeof days === "string") return { ok: false, error: days };
    if (days == null) return { ok: false, error: "Enter how many days between repeats" };
    recurrenceDays = days;
  }

  return {
    ok: true,
    input: {
      type: v.type,
      title,
      description: v.description.trim() || null,
      parentId,
      status: v.status,
      progress: v.status === "done" ? 100 : v.progress,
      priority: v.priority,
      roomId: v.roomId || null,
      vendorId: v.vendorId || null,
      assigneeId: v.assigneeId || null,
      startDate: v.startDate || null,
      dueDate: v.dueDate || null,
      estCostCents: est.cents,
      actualCostCents: actual.cents,
      estDurationDays: duration,
      onHold: v.onHold,
      onHoldReason: v.onHold ? v.onHoldReason.trim() || null : null,
      recurrenceDays,
      recurrenceAnchor: recurrenceDays != null ? v.recurrenceAnchor : null,
    },
  };
}
