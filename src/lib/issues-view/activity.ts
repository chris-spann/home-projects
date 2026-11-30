// Turns raw activity rows into sentences like "Dev changed status from To Do → In Progress".
import { formatCents } from "@/lib/ui";
import {
  ISSUE_STATUSES,
  ISSUE_TYPES,
  PRIORITIES,
  type ActivityEntry,
  type QuoteStatus,
} from "@/lib/types";
import { formatDate } from "./format";

/** id -> display name for users, rooms, vendors and issues (by title). */
export type NameLookup = Record<string, string>;

const FIELD_LABELS: Record<string, string> = {
  title: "title",
  description: "description",
  type: "type",
  status: "status",
  priority: "priority",
  parentId: "parent",
  roomId: "room",
  vendorId: "contractor",
  assigneeId: "assignee",
  startDate: "start date",
  dueDate: "due date",
  estCostCents: "estimate",
  actualCostCents: "actual cost",
  amountCents: "amount",
  estDurationDays: "duration",
  progress: "progress",
  onHold: "on hold",
  onHoldReason: "hold reason",
  recurrenceDays: "repeat interval",
  recurrenceAnchor: "repeat anchor",
  notes: "notes",
};

const QUOTE_STATUS_LABEL: Record<QuoteStatus, string> = {
  pending: "Pending",
  accepted: "Accepted",
  rejected: "Rejected",
};

const labelFrom = (list: { value: string; label: string }[], v: string) =>
  list.find((x) => x.value === v)?.label ?? v;

export function fieldLabel(field: string): string {
  return FIELD_LABELS[field] ?? field.replace(/([A-Z])/g, " $1").toLowerCase();
}

export function formatValue(
  field: string | null,
  value: string | null,
  names: NameLookup = {},
  action?: ActivityEntry["action"],
): string | null {
  if (value == null || value === "") return null;
  switch (field) {
    case "status":
      if (action === "quote_updated" || action === "quote_added") {
        return QUOTE_STATUS_LABEL[value as QuoteStatus] ?? value;
      }
      return labelFrom(ISSUE_STATUSES, value);
    case "priority":
      return labelFrom(PRIORITIES, value);
    case "type":
      return labelFrom(ISSUE_TYPES, value);
    case "estCostCents":
    case "actualCostCents":
    case "amountCents": {
      const n = Number(value);
      return Number.isFinite(n) ? formatCents(n) : value;
    }
    case "startDate":
    case "dueDate":
      return formatDate(value);
    case "progress":
      return `${value}%`;
    case "estDurationDays":
      return `${value} day${value === "1" ? "" : "s"}`;
    case "recurrenceDays":
      return `every ${value} day${value === "1" ? "" : "s"}`;
    case "recurrenceAnchor":
      return value === "completion" ? "completion date" : value === "due" ? "due date" : value;
    case "onHold":
      return value === "true" ? "on" : value === "false" ? "off" : value;
    default:
      // Older entries were written with internal "HP-12: " prefixes; never show those.
      return names[value] ?? value.replace(/^HP-\d+:?\s*/, "");
  }
}

function changeSentence(subject: string, oldText: string | null, newText: string | null): string {
  if (oldText && newText) return `changed ${subject} from ${oldText} → ${newText}`;
  if (newText) return `set ${subject} to ${newText}`;
  if (oldText) return `cleared ${subject} (was ${oldText})`;
  return `updated ${subject}`;
}

export function formatActivity(entry: ActivityEntry, names: NameLookup = {}): string {
  const actor = entry.actorName ?? (entry.actorId ? names[entry.actorId] : null) ?? "Someone";
  const { field, action } = entry;
  const oldText = formatValue(field, entry.oldValue, names, action);
  const newText = formatValue(field, entry.newValue, names, action);

  const body = (() => {
    switch (action) {
      case "created":
        return "created this task";
      case "deleted":
        return newText || oldText ? `deleted ${newText ?? oldText}` : "deleted this task";
      case "updated":
        if (!field) return "updated this task";
        if (field === "description") return "updated the description";
        if (field === "rank") return "reordered this task";
        if (field === "onHold") return newText === "on" ? "put this on hold" : "took this off hold";
        return changeSentence(fieldLabel(field), oldText, newText);
      case "link_added":
      case "link_removed": {
        const verb = action === "link_added" ? "added" : "removed";
        const target =
          names[entry.newValue ?? ""] ?? names[entry.oldValue ?? ""] ?? newText ?? oldText;
        const kind =
          field === "blocks"
            ? "a blocking link"
            : field === "relates"
              ? "a related link"
              : "a link";
        return target ? `${verb} ${kind} with ${target}` : `${verb} ${kind}`;
      }
      case "attachment_added":
        return newText ? `attached ${newText}` : "added an attachment";
      case "attachment_removed":
        return oldText || newText
          ? `removed attachment ${oldText ?? newText}`
          : "removed an attachment";
      case "quote_added":
        return newText ? `added a quote: ${newText}` : "added a quote";
      case "quote_updated":
        if (!field) return "updated a quote";
        return changeSentence(`quote ${fieldLabel(field)}`, oldText, newText);
      case "status_synced":
        return `changed something inside, so status moved ${oldText ?? "?"} → ${newText ?? "?"} automatically`;
      case "recurred":
        return newText
          ? `completed a repeat — next one ${newText}`
          : "completed a repeat — next one created";
      default:
        return String(action);
    }
  })();

  return `${actor} ${body}`;
}
