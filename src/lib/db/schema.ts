// Database schema. Must stay compatible with BOTH local PGlite and Aurora DSQL:
//  - No foreign keys (DSQL doesn't support them) — referential integrity is enforced in src/lib/repo.
//  - No JSON/JSONB columns, no sequences/serial — ids are app-generated UUIDs.
//  - Money is stored as integer cents.
import {
  boolean,
  date,
  index,
  integer,
  pgTable,
  primaryKey,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from "drizzle-orm/pg-core";

const id = () => uuid("id").primaryKey().defaultRandom();
const createdAt = () => timestamp("created_at", { withTimezone: true }).notNull().defaultNow();
const updatedAt = () => timestamp("updated_at", { withTimezone: true }).notNull().defaultNow();

export const users = pgTable(
  "users",
  {
    id: id(),
    email: text("email").notNull(),
    name: text("name").notNull(),
    passwordHash: text("password_hash").notNull(),
    createdAt: createdAt(),
  },
  (t) => [uniqueIndex("users_email_idx").on(t.email)],
);

export const sessions = pgTable(
  "sessions",
  {
    // sha256 of the session token; the raw token only lives in the cookie.
    id: text("id").primaryKey(),
    userId: uuid("user_id").notNull(),
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
    createdAt: createdAt(),
  },
  (t) => [index("sessions_user_idx").on(t.userId)],
);

export const rooms = pgTable("rooms", {
  id: id(),
  name: text("name").notNull(),
  color: text("color"), // hex, e.g. "#2563eb"
  createdAt: createdAt(),
});

export const vendors = pgTable("vendors", {
  id: id(),
  name: text("name").notNull(),
  trade: text("trade"), // "Plumber", "Electrician", ...
  phone: text("phone"),
  email: text("email"),
  website: text("website"),
  notes: text("notes"),
  preferredContact: text("preferred_contact").$type<"call" | "text" | "email" | "website">(),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
});

export const issues = pgTable(
  "issues",
  {
    id: id(),
    // Short human key like "HP-42", assigned by the repo on create (max+1).
    key: integer("key").notNull(),
    type: text("type").notNull(), // IssueType
    parentId: uuid("parent_id"), // epic -> task -> subtask
    title: text("title").notNull(),
    description: text("description"),
    status: text("status").notNull(), // IssueStatus
    priority: text("priority").notNull(), // Priority
    rank: text("rank").notNull(), // fractional-indexing key, global order
    roomId: uuid("room_id"),
    vendorId: uuid("vendor_id"),
    assigneeId: uuid("assignee_id"),
    startDate: date("start_date"),
    dueDate: date("due_date"),
    estCostCents: integer("est_cost_cents"),
    actualCostCents: integer("actual_cost_cents"),
    estDurationDays: integer("est_duration_days"), // used for critical path
    // 0–100 "how far along" estimate, set with a slider. Null = not set (treated as 0; done = 100).
    // Nullable with no default so the column can be added to an existing DSQL table.
    progress: integer("progress"),
    onHold: boolean("on_hold").notNull().default(false),
    onHoldReason: text("on_hold_reason"),
    // Recurrence: when an issue with recurrenceDays is marked done, the repo creates the
    // next instance due `recurrenceDays` after completion (or after the due date, per anchor).
    recurrenceDays: integer("recurrence_days"),
    recurrenceAnchor: text("recurrence_anchor"), // "completion" | "due"
    recurrenceSeriesId: uuid("recurrence_series_id"),
    createdBy: uuid("created_by"),
    completedAt: timestamp("completed_at", { withTimezone: true }),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [
    uniqueIndex("issues_key_idx").on(t.key),
    index("issues_parent_idx").on(t.parentId),
    index("issues_status_idx").on(t.status),
  ],
);

// One directed row per relationship. type "blocks": source blocks target
// (target can't really start until source is done). "relates" is undirected in meaning.
export const issueLinks = pgTable(
  "issue_links",
  {
    id: id(),
    sourceId: uuid("source_id").notNull(),
    targetId: uuid("target_id").notNull(),
    type: text("type").notNull(), // LinkType
    createdAt: createdAt(),
  },
  (t) => [
    uniqueIndex("issue_links_unique_idx").on(t.sourceId, t.targetId, t.type),
    index("issue_links_target_idx").on(t.targetId),
  ],
);

export const quotes = pgTable(
  "quotes",
  {
    id: id(),
    issueId: uuid("issue_id").notNull(),
    vendorId: uuid("vendor_id").notNull(),
    amountCents: integer("amount_cents").notNull(),
    status: text("status").notNull(), // QuoteStatus
    notes: text("notes"),
    createdAt: createdAt(),
  },
  (t) => [index("quotes_issue_idx").on(t.issueId)],
);

export const attachments = pgTable(
  "attachments",
  {
    id: id(),
    issueId: uuid("issue_id").notNull(),
    s3Key: text("s3_key").notNull(),
    filename: text("filename").notNull(),
    contentType: text("content_type").notNull(),
    sizeBytes: integer("size_bytes").notNull(),
    kind: text("kind").notNull(), // AttachmentKind
    uploadedBy: uuid("uploaded_by"),
    createdAt: createdAt(),
  },
  (t) => [index("attachments_issue_idx").on(t.issueId)],
);

// Append-only history, written in the same transaction as each mutation.
export const activity = pgTable(
  "activity",
  {
    id: id(),
    issueId: uuid("issue_id").notNull(),
    actorId: uuid("actor_id"),
    action: text("action").notNull(), // ActivityAction
    field: text("field"),
    oldValue: text("old_value"),
    newValue: text("new_value"),
    at: timestamp("at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("activity_issue_idx").on(t.issueId, t.at)],
);

// Per-user preferences (e.g. issue-list columns). Value is a JSON string — DSQL has no JSON columns.
export const userSettings = pgTable(
  "user_settings",
  {
    userId: uuid("user_id").notNull(),
    key: text("key").notNull(),
    value: text("value").notNull(),
    updatedAt: updatedAt(),
  },
  (t) => [primaryKey({ columns: [t.userId, t.key] })],
);

// Free-form notes on an issue, newest first. Separate from `activity` (which is system-written).
export const notes = pgTable(
  "notes",
  {
    id: id(),
    issueId: uuid("issue_id").notNull(),
    authorId: uuid("author_id").notNull(),
    body: text("body").notNull(),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [index("notes_issue_idx").on(t.issueId, t.createdAt)],
);

// The "Ask Claude" thread on an issue: one shared conversation per issue, oldest first.
// `role` is "user" (a household member asked; authorId set) or "assistant" (Claude replied;
// authorId null). JSON is stored as text (DSQL has no JSON columns):
//  - `sources`: [{url,title}] web pages Claude cited; null when none.
//  - `attachmentIds`: photos the asker attached to the question; null when none.
//  - `proposals`: changes Claude suggested, each with its applied/dismissed state; null when none.
export const chatMessages = pgTable(
  "chat_messages",
  {
    id: id(),
    issueId: uuid("issue_id").notNull(),
    role: text("role").notNull().$type<"user" | "assistant">(),
    authorId: uuid("author_id"),
    body: text("body").notNull(),
    sources: text("sources"),
    attachmentIds: text("attachment_ids"),
    proposals: text("proposals"),
    createdAt: createdAt(),
  },
  (t) => [index("chat_messages_issue_idx").on(t.issueId, t.createdAt)],
);

// What each Claude answer cost, kept even when its issue is deleted (it's the bill).
export const aiUsage = pgTable(
  "ai_usage",
  {
    id: id(),
    issueId: uuid("issue_id"),
    userId: uuid("user_id"),
    model: text("model").notNull(),
    inputTokens: integer("input_tokens").notNull(),
    outputTokens: integer("output_tokens").notNull(),
    cacheWriteTokens: integer("cache_write_tokens").notNull(),
    cacheReadTokens: integer("cache_read_tokens").notNull(),
    webSearches: integer("web_searches").notNull(),
    // Estimated cost in millionths of a dollar (an answer costs cents, so cents are too coarse).
    costMicros: integer("cost_micros").notNull(),
    createdAt: createdAt(),
  },
  (t) => [index("ai_usage_created_idx").on(t.createdAt)],
);

// Household-wide settings (one row per key), e.g. the home profile Claude is given. Value is a
// JSON string.
export const householdSettings = pgTable("household_settings", {
  key: text("key").primaryKey(),
  value: text("value").notNull(),
  updatedBy: uuid("updated_by"),
  updatedAt: updatedAt(),
});

// The same running log, but about a contractor: calls, impressions, who to ask for.
export const vendorNotes = pgTable(
  "vendor_notes",
  {
    id: id(),
    vendorId: uuid("vendor_id").notNull(),
    authorId: uuid("author_id").notNull(),
    body: text("body").notNull(),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [index("vendor_notes_vendor_idx").on(t.vendorId, t.createdAt)],
);

// Household ratings of a contractor's past work. A review may point at a task here, but doesn't
// have to: plenty of past jobs predate the app.
export const vendorReviews = pgTable(
  "vendor_reviews",
  {
    id: id(),
    vendorId: uuid("vendor_id").notNull(),
    authorId: uuid("author_id").notNull(),
    rating: integer("rating").notNull(), // 1–5
    work: text("work"), // "Replaced the water heater"
    workDate: date("work_date"),
    issueId: uuid("issue_id"),
    comment: text("comment"),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [index("vendor_reviews_vendor_idx").on(t.vendorId, t.createdAt)],
);
