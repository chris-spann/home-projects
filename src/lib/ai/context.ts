// What Claude knows about the page it's asked from: the item, its description (often the
// step-by-step plan), where it sits in its project, how far along everything is, and the
// household's notes, history, quotes and contractors, the house itself, and which photos exist
// (Claude asks to see them with view_photos). Rebuilt on every question, so Claude always sees
// the current state. Pure (no I/O) so it can be tested.
import { formatActivity, type NameLookup } from "@/lib/issues-view/activity";
import { parseSteps } from "@/lib/domain/checklist";
import { formatCents } from "@/lib/domain/rollup";
import {
  CLOSED_STATUSES,
  ISSUE_STATUSES,
  ISSUE_TYPES,
  PRIORITIES,
  type Attachment,
  type HomeProfile,
  type IssueDetail,
  type IssueWithMeta,
  type Vendor,
} from "@/lib/types";

/** Most recent history entries included; older ones add little. */
export const MAX_ACTIVITY = 40;
/** Most recent notes included. */
export const MAX_NOTES = 30;

export interface ContextInput {
  detail: IssueDetail;
  /** Every issue in the household (for the project tree). */
  issues: IssueWithMeta[];
  vendors: Vendor[];
  /** id -> name for users, rooms, vendors and issues, for history sentences. */
  names: NameLookup;
  today: string;
  home: HomeProfile;
}

const label = (list: { value: string; label: string }[], v: string) =>
  list.find((x) => x.value === v)?.label ?? v;
const typeName = (i: Pick<IssueWithMeta, "type">) => label(ISSUE_TYPES, i.type);
const statusName = (i: Pick<IssueWithMeta, "status">) => label(ISSUE_STATUSES, i.status);
const ref = (i: Pick<IssueWithMeta, "key" | "title" | "type">) =>
  `${typeName(i)} HP-${i.key} "${i.title}"`;
const isClosed = (i: Pick<IssueWithMeta, "status">) => CLOSED_STATUSES.includes(i.status);

/** One line per item: status, progress, dates and anything holding it up. */
function summaryLine(i: IssueWithMeta, today: string): string {
  const bits = [statusName(i), `${i.progressPct}% done`];
  if (i.dueDate) {
    bits.push(`due ${i.dueDate}${!isClosed(i) && i.dueDate < today ? " (OVERDUE)" : ""}`);
  }
  if (i.assigneeName) bits.push(`assigned to ${i.assigneeName}`);
  if (i.vendorName) bits.push(`contractor ${i.vendorName}`);
  if (i.blocked) bits.push("BLOCKED");
  if (i.onHold) bits.push(`ON HOLD${i.onHoldReason ? ` (${i.onHoldReason})` : ""}`);
  return `${ref(i)}: ${bits.join(" · ")}`;
}

function rootOf(detail: IssueDetail): IssueWithMeta {
  return detail.ancestors[0] ?? detail.issue;
}

/** The whole project (or the item's own branch, for a task with no project) as an indented
 *  list, children in their manual order, with the current item marked. */
function projectTree(input: ContextInput): string {
  const { detail, issues, today } = input;
  const root = rootOf(detail);
  const kids = new Map<string, IssueWithMeta[]>();
  for (const i of issues) {
    if (!i.parentId) continue;
    const list = kids.get(i.parentId) ?? [];
    list.push(i);
    kids.set(i.parentId, list);
  }
  for (const list of kids.values()) list.sort((a, b) => (a.rank < b.rank ? -1 : 1));

  const lines: string[] = [];
  const walk = (i: IssueWithMeta, depth: number) => {
    const here = i.id === detail.issue.id ? "   <-- THE PAGE THE USER IS ON" : "";
    lines.push(`${"  ".repeat(depth)}- ${summaryLine(i, today)}${here}`);
    for (const c of kids.get(i.id) ?? []) walk(c, depth + 1);
  };
  walk(root, 0);
  return lines.join("\n");
}

function money(cents: number | null): string | null {
  return cents == null ? null : formatCents(cents);
}

function currentItem(input: ContextInput): string {
  const { detail, today } = input;
  const i = detail.issue;
  const rows: [string, string | null | undefined][] = [
    ["Type", typeName(i)],
    ["Key", `HP-${i.key}`],
    ["Title", i.title],
    ["Status", statusName(i)],
    ["Priority", label(PRIORITIES, i.priority)],
    [
      "Progress",
      i.progressFromChildren
        ? `${i.progressPct}% (average of its ${i.childCount} sub-items; ${i.doneChildCount} done)`
        : `${i.progressPct}%${i.progress == null && i.status !== "done" ? " (not set)" : ""}`,
    ],
    ["Start date", i.startDate],
    [
      "Due date",
      i.dueDate && `${i.dueDate}${!isClosed(i) && i.dueDate < today ? " (OVERDUE)" : ""}`,
    ],
    ["Estimated duration", i.estDurationDays != null ? `${i.estDurationDays} days` : null],
    ["Room", i.roomName],
    ["Assigned to", i.assigneeName],
    ["Contractor", i.vendorName],
    ["Estimated cost", money(i.estCostCents)],
    ["Actual cost", money(i.actualCostCents)],
    [
      "Budget incl. sub-items",
      i.childCount > 0
        ? `est ${formatCents(i.rollup.estCents)}, actual ${formatCents(i.rollup.actualCents)}`
        : null,
    ],
    ["On hold", i.onHold ? (i.onHoldReason ?? "yes, no reason given") : null],
    [
      "Repeats",
      i.recurrenceDays != null
        ? `every ${i.recurrenceDays} days after ${i.recurrenceAnchor === "due" ? "the due date" : "completion"}`
        : null,
    ],
    ["Completed at", i.completedAt],
  ];
  const lines = rows.filter(([, v]) => v != null && v !== "").map(([k, v]) => `${k}: ${v}`);

  const linkList = (title: string, list: IssueWithMeta[]) =>
    list.length ? `${title}:\n${list.map((x) => `  - ${summaryLine(x, today)}`).join("\n")}` : null;
  return [
    ...lines,
    linkList("Waiting on (must finish first)", detail.blockedBy),
    linkList("Blocks (waiting on this)", detail.blocks),
    linkList("Related", detail.related),
  ]
    .filter(Boolean)
    .join("\n");
}

function notesSection(detail: IssueDetail): string {
  if (!detail.notes.length) return "(no notes yet)";
  return detail.notes
    .slice(0, MAX_NOTES)
    .map((n) => `- ${n.createdAt.slice(0, 10)}, ${n.authorName ?? "someone"}: ${n.body}`)
    .join("\n");
}

function activitySection(input: ContextInput): string {
  const entries = [...input.detail.activity]
    .sort((a, b) => (a.at < b.at ? 1 : -1))
    .slice(0, MAX_ACTIVITY);
  if (!entries.length) return "(no history)";
  return entries.map((e) => `- ${e.at.slice(0, 10)}: ${formatActivity(e, input.names)}`).join("\n");
}

function contractorLines(v: Vendor): string {
  const bits = [
    v.trade && `trade: ${v.trade}`,
    v.phone && `phone: ${v.phone}`,
    v.email && `email: ${v.email}`,
    v.website && `website: ${v.website}`,
    v.preferredContact && `prefers: ${v.preferredContact}`,
  ].filter(Boolean);
  const head = `- ${v.name}${bits.length ? ` (${bits.join(", ")})` : ""}`;
  return v.notes ? `${head}\n  Notes: ${v.notes}` : head;
}

function quotesAndContractors(input: ContextInput): string {
  const { detail, vendors } = input;
  const byId = new Map(vendors.map((v) => [v.id, v]));
  const quotes = detail.quotes.map(
    (q) =>
      `- ${q.vendorName}: ${formatCents(q.amountCents)}, ${q.status}${q.notes ? ` (${q.notes})` : ""}`,
  );
  const ids = new Set([
    ...(detail.issue.vendorId ? [detail.issue.vendorId] : []),
    ...detail.quotes.map((q) => q.vendorId),
  ]);
  const people = [...ids].flatMap((id) => {
    const v = byId.get(id);
    return v ? [contractorLines(v)] : [];
  });
  return [
    quotes.length ? `Quotes:\n${quotes.join("\n")}` : "Quotes: none",
    people.length ? `Contractors involved:\n${people.join("\n")}` : null,
  ]
    .filter(Boolean)
    .join("\n");
}

/** Every contractor, so a quote can name one. */
function contractorList(vendors: Vendor[]): string {
  if (!vendors.length) return "(none yet)";
  return vendors.map((v) => `- id ${v.id}: ${v.name}${v.trade ? ` (${v.trade})` : ""}`).join("\n");
}

/** Files on the item. Claude sees an image only by calling view_photos with its id. */
function photosSection(attachments: Attachment[]): string {
  if (!attachments.length) return "(no photos or files on this item)";
  return [...attachments]
    .sort((a, b) => (a.createdAt < b.createdAt ? 1 : -1))
    .map((a) => {
      const what = `${a.filename} (${a.kind}, added ${a.createdAt.slice(0, 10)})`;
      return a.contentType.startsWith("image/")
        ? `- id ${a.id}: ${what}`
        : `- ${what}: not an image, can't be viewed`;
    })
    .join("\n");
}

function checklistSection(description: string | null): string | null {
  const steps = parseSteps(description);
  if (!steps.length) return null;
  const done = steps.filter((s) => s.done).length;
  const next = steps.find((s) => !s.done);
  return [
    `${done} of ${steps.length} steps ticked as done.${next ? ` First unticked: step ${next.index}.` : ""}`,
    ...steps.map((s) => `- Step ${s.index} [${s.done ? "x" : " "}] ${s.text}`),
  ].join("\n");
}

function homeSection(h: HomeProfile): string {
  const local = [h.city, h.region, h.postalCode].filter(Boolean);
  // The country alone (it defaults to US) doesn't count as filling the profile in.
  const place = local.length ? [...local, h.country].filter(Boolean).join(", ") : "";
  const lines = [
    place && `Location: ${place}`,
    h.yearBuilt && `Built: ${h.yearBuilt}`,
    h.homeType && `Type: ${h.homeType}`,
    h.about && `About the house:\n${h.about}`,
  ].filter(Boolean);
  return lines.length
    ? lines.join("\n")
    : "(not filled in yet: the household can add it on the Your house page)";
}

/** The context block that opens every conversation with Claude. */
export function buildIssueContext(input: ContextInput): string {
  const { detail } = input;
  const root = rootOf(detail);
  const description = detail.issue.description?.trim();
  const checklist = checklistSection(detail.issue.description);
  const path = [...detail.ancestors, detail.issue].map((a) => ref(a)).join(" > ");

  return [
    `<today>${input.today}</today>`,
    `<house>\n${homeSection(input.home)}\n</house>`,
    `<page>The user is looking at ${ref(detail.issue)}.\nLocation: ${path}</page>`,
    `<current_item>\n${currentItem(input)}\n</current_item>`,
    `<description>\n${description || "(no description)"}\n</description>`,
    ...(checklist ? [`<checklist>\n${checklist}\n</checklist>`] : []),
    `<project_tree root="${root.title.replace(/"/g, "'")}">\n${projectTree(input)}\n</project_tree>`,
    `<notes newest_first="true">\n${notesSection(detail)}\n</notes>`,
    `<history newest_first="true">\n${activitySection(input)}\n</history>`,
    `<quotes_and_contractors>\n${quotesAndContractors(input)}\n</quotes_and_contractors>`,
    `<contractors>\n${contractorList(input.vendors)}\n</contractors>`,
    `<photos>\n${photosSection(detail.attachments)}\n</photos>`,
  ].join("\n\n");
}
