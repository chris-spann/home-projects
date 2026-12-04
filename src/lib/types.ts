// Shared domain types. Everything UI and server code passes around lives here.
// Dates are ISO strings ("2026-12-01" for date-only, full ISO for timestamps) so values
// cross the server/client boundary unchanged.

export type IssueType = "epic" | "task" | "subtask";
export type IssueStatus = "backlog" | "todo" | "in_progress" | "done" | "wont_do";
export type Priority = "low" | "medium" | "high" | "urgent";
export type LinkType = "blocks" | "relates";
export type QuoteStatus = "pending" | "accepted" | "rejected";
export type AttachmentKind = "photo" | "before" | "after" | "receipt" | "doc";
export type RecurrenceAnchor = "completion" | "due";
export type ActivityAction =
  | "created"
  | "updated"
  | "deleted"
  | "link_added"
  | "link_removed"
  | "attachment_added"
  | "attachment_removed"
  | "quote_added"
  | "quote_updated"
  | "recurred"
  /** Status changed automatically to stay in step with its tasks/subtasks (or its parent). */
  | "status_synced";

export const ISSUE_TYPES: { value: IssueType; label: string }[] = [
  { value: "epic", label: "Project" },
  { value: "task", label: "Task" },
  { value: "subtask", label: "Subtask" },
];

export const ISSUE_STATUSES: { value: IssueStatus; label: string }[] = [
  { value: "backlog", label: "Backlog" },
  { value: "todo", label: "To Do" },
  { value: "in_progress", label: "In Progress" },
  { value: "done", label: "Done" },
  { value: "wont_do", label: "Won't Do" },
];

/** Statuses that count as finished: they no longer block anything. */
export const CLOSED_STATUSES: IssueStatus[] = ["done", "wont_do"];

export const PRIORITIES: { value: Priority; label: string }[] = [
  { value: "urgent", label: "Urgent" },
  { value: "high", label: "High" },
  { value: "medium", label: "Medium" },
  { value: "low", label: "Low" },
];

export const ATTACHMENT_KINDS: { value: AttachmentKind; label: string }[] = [
  { value: "photo", label: "Photo" },
  { value: "before", label: "Before" },
  { value: "after", label: "After" },
  { value: "receipt", label: "Receipt" },
  { value: "doc", label: "Document" },
];

export interface User {
  id: string;
  email: string;
  name: string;
}

export interface Room {
  id: string;
  name: string;
  color: string | null;
}

export const CONTACT_METHODS = [
  { value: "call", label: "Call" },
  { value: "text", label: "Text" },
  { value: "email", label: "Email" },
  { value: "website", label: "Website" },
] as const;
export type ContactMethod = (typeof CONTACT_METHODS)[number]["value"];

export interface Vendor {
  id: string;
  name: string;
  trade: string | null;
  phone: string | null;
  email: string | null;
  website: string | null;
  notes: string | null;
  /** How they'd like to be reached; null = no preference. */
  preferredContact: ContactMethod | null;
}

export interface Issue {
  id: string;
  key: number; // display as `HP-${key}`
  type: IssueType;
  parentId: string | null;
  title: string;
  description: string | null;
  status: IssueStatus;
  priority: Priority;
  rank: string;
  roomId: string | null;
  vendorId: string | null;
  assigneeId: string | null;
  startDate: string | null;
  dueDate: string | null;
  estCostCents: number | null;
  actualCostCents: number | null;
  estDurationDays: number | null;
  /** 0–100 slider estimate; null = not set. Use IssueWithMeta.progressPct for display. */
  progress: number | null;
  onHold: boolean;
  onHoldReason: string | null;
  recurrenceDays: number | null;
  recurrenceAnchor: RecurrenceAnchor | null;
  recurrenceSeriesId: string | null;
  createdBy: string | null;
  completedAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface CostRollup {
  /** Own cost plus all descendants' costs. Null parts count as 0. */
  estCents: number;
  actualCents: number;
  /** actual - est, only over issues that have BOTH an estimate and an actual. */
  varianceCents: number;
}

/** An issue as shown in lists/graphs: the row plus derived state. */
export interface IssueWithMeta extends Issue {
  /** Derived: true if any "blocks" source of this task is not in CLOSED_STATUSES. */
  blocked: boolean;
  /** Ids of open tasks blocking this one. */
  openBlockerIds: string[];
  /** Ids of issues this one blocks (any status). */
  blockingIds: string[];
  childCount: number;
  doneChildCount: number;
  rollup: CostRollup;
  /**
   * Display progress 0–100. Leaf issues: their slider value (done = 100). Issues with children
   * (projects, tasks with subtasks): the average of their children, ignoring won't-do.
   */
  progressPct: number;
  /** True when progressPct is computed from children rather than set directly. */
  progressFromChildren: boolean;
  noteCount: number;
  roomName: string | null;
  vendorName: string | null;
  assigneeName: string | null;
  /** Projects only: the name-based URL segment, /projects/<slug> (see lib/routes). */
  slug: string | null;
}

export interface IssueLink {
  id: string;
  sourceId: string;
  targetId: string;
  type: LinkType;
}

export interface Quote {
  id: string;
  issueId: string;
  vendorId: string;
  vendorName: string;
  amountCents: number;
  status: QuoteStatus;
  notes: string | null;
  createdAt: string;
}

export interface Attachment {
  id: string;
  issueId: string;
  s3Key: string;
  filename: string;
  contentType: string;
  sizeBytes: number;
  kind: AttachmentKind;
  uploadedBy: string | null;
  createdAt: string;
}

export interface ActivityEntry {
  id: string;
  issueId: string;
  actorId: string | null;
  actorName: string | null;
  action: ActivityAction;
  field: string | null;
  oldValue: string | null;
  newValue: string | null;
  at: string;
}

export interface VendorReview {
  id: string;
  vendorId: string;
  authorId: string;
  authorName: string | null;
  /** 1–5 */
  rating: number;
  work: string | null;
  workDate: string | null;
  issueId: string | null;
  issueTitle: string | null;
  comment: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface ReviewInput {
  rating: number;
  work?: string | null;
  workDate?: string | null;
  issueId?: string | null;
  comment?: string | null;
}

export interface RatingSummary {
  average: number | null;
  count: number;
}

/** What every note has, whatever it's attached to. */
export interface BaseNote {
  id: string;
  authorId: string;
  authorName: string | null;
  body: string;
  createdAt: string;
  updatedAt: string;
}

export interface VendorNote extends BaseNote {
  vendorId: string;
}

export interface Note {
  id: string;
  issueId: string;
  authorId: string;
  authorName: string | null;
  body: string;
  createdAt: string;
  updatedAt: string;
}

/** A web page Claude cited in a reply. */
export interface ChatSource {
  url: string;
  title: string | null;
}

/** Fields Claude may suggest changing on the item it's asked about. */
export type ProposedPatch = Partial<
  Pick<
    Issue,
    | "status"
    | "priority"
    | "progress"
    | "startDate"
    | "dueDate"
    | "estCostCents"
    | "actualCostCents"
    | "onHold"
    | "onHoldReason"
  >
>;

/** A change Claude suggested, which someone in the household can apply or dismiss. */
export type ProposalChange =
  | { kind: "update_item"; patch: ProposedPatch }
  | { kind: "add_subtasks"; items: { title: string; description: string | null }[] }
  | { kind: "add_note"; body: string }
  | { kind: "check_steps"; steps: number[]; done: boolean }
  | {
      kind: "add_quote";
      vendorId: string;
      vendorName: string;
      amountCents: number;
      notes: string | null;
    };

export type ChatProposal = ProposalChange & {
  /** The tool call's id; unique within the message. */
  id: string;
  /** Claude's one-line reason. */
  why: string | null;
  status: "pending" | "applied" | "dismissed";
  resolvedByName: string | null;
  resolvedAt: string | null;
};

/** One message in an issue's "Ask Claude" thread. */
export interface ChatMessage {
  id: string;
  issueId: string;
  role: "user" | "assistant";
  /** The household member who asked; null for Claude's replies. */
  authorId: string | null;
  authorName: string | null;
  body: string;
  sources: ChatSource[];
  /** Photos attached to a question (attachment ids on the issue). */
  attachmentIds: string[];
  /** Changes Claude suggested in a reply. */
  proposals: ChatProposal[];
  createdAt: string;
}

/** Facts about the house that Claude gets with every question. Blank = unknown. */
export interface HomeProfile {
  city: string;
  /** State or province. */
  region: string;
  postalCode: string;
  /** Two-letter country code. */
  country: string;
  yearBuilt: number | null;
  /** "Single-family, 2 stories, crawlspace", … */
  homeType: string;
  /** Systems, appliances, quirks: panel size, water heater, roof age, septic, … */
  about: string;
}

export const EMPTY_HOME_PROFILE: HomeProfile = {
  city: "",
  region: "",
  postalCode: "",
  country: "US",
  yearBuilt: null,
  homeType: "",
  about: "",
};

export interface IssueDetail {
  issue: IssueWithMeta;
  parent: IssueWithMeta | null;
  /** Ancestors from root epic down to the direct parent. */
  ancestors: IssueWithMeta[];
  children: IssueWithMeta[];
  blockedBy: IssueWithMeta[]; // sources of "blocks" links into this task
  blocks: IssueWithMeta[]; // targets of "blocks" links out of this task
  related: IssueWithMeta[];
  /** Raw links touching this task, so the UI can remove them by id. */
  links: IssueLink[];
  quotes: Quote[];
  attachments: Attachment[];
  activity: ActivityEntry[];
  notes: Note[];
}

export interface IssueFilter {
  status?: IssueStatus[];
  type?: IssueType[];
  roomId?: string;
  vendorId?: string;
  assigneeId?: string;
  parentId?: string | null; // null = top level only
  blocked?: boolean;
  /** "Ready to work": status todo/backlog, not blocked, not on hold. */
  ready?: boolean;
  search?: string;
}

/** Fields a user can set when creating a task. Server owns id/key/rank/timestamps. */
export type IssueInput = {
  type: IssueType;
  title: string;
} & Partial<
  Omit<
    Issue,
    | "id"
    | "key"
    | "rank"
    | "type"
    | "title"
    | "createdBy"
    | "completedAt"
    | "createdAt"
    | "updatedAt"
  >
>;

export type IssuePatch = Partial<Omit<IssueInput, "recurrenceSeriesId">>;

export const issueKey = (key: number) => `HP-${key}`;
