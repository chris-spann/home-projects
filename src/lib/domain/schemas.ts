// Zod schemas for server-action input. Pure, so client forms can reuse them for inline checks.
// The repo re-validates everything (references, hierarchy, cycles); these guard shapes/types.
import { z } from "zod";

const MAX_INT = 2_147_483_647;

const id = z.guid({ error: "Invalid id" });
const optionalId = id.nullable().optional();
const text = (label: string, max: number) =>
  z
    .string({ error: `${label} must be text` })
    .max(max, `${label} must be at most ${max} characters`);
const optionalText = (label: string, max: number) => text(label, max).nullable().optional();
const date = (label: string) =>
  z.iso
    .date({ error: `${label} must be a date (YYYY-MM-DD)` })
    .nullable()
    .optional();
const wholeNumber = (label: string, min: number, max: number) =>
  z
    .int({ error: `${label} must be a whole number` })
    .min(min, `${label} must be at least ${min}`)
    .max(max, `${label} is too large`);
const cents = (label: string) => wholeNumber(label, 0, MAX_INT).nullable().optional();

export const issueTypeSchema = z.enum(["epic", "task", "subtask"], { error: "Unknown kind" });
export const issueStatusSchema = z.enum(["backlog", "todo", "in_progress", "done", "wont_do"], {
  error: "Unknown status",
});
export const prioritySchema = z.enum(["low", "medium", "high", "urgent"], {
  error: "Unknown priority",
});
export const linkTypeSchema = z.enum(["blocks", "relates"], { error: "Unknown link type" });
export const quoteStatusSchema = z.enum(["pending", "accepted", "rejected"], {
  error: "Unknown quote status",
});

const title = text("Title", 200).trim().min(1, "Title is required");

const issueFields = {
  parentId: optionalId,
  description: optionalText("Description", 20_000),
  status: issueStatusSchema.optional(),
  priority: prioritySchema.optional(),
  roomId: optionalId,
  vendorId: optionalId,
  assigneeId: optionalId,
  startDate: date("Start date"),
  dueDate: date("Due date"),
  estCostCents: cents("Estimated cost"),
  actualCostCents: cents("Actual cost"),
  estDurationDays: wholeNumber("Estimated duration", 0, 3650).nullable().optional(),
  progress: wholeNumber("Progress", 0, 100).nullable().optional(),
  onHold: z.boolean({ error: "On hold must be true or false" }).optional(),
  onHoldReason: optionalText("On-hold reason", 500),
  recurrenceDays: wholeNumber("Repeat interval", 1, 3650).nullable().optional(),
  recurrenceAnchor: z
    .enum(["completion", "due"], { error: "Unknown recurrence anchor" })
    .nullable()
    .optional(),
};

export const issueInputSchema = z.object({
  type: issueTypeSchema,
  title,
  ...issueFields,
  recurrenceSeriesId: optionalId,
});

const importItem = z.object({ title, ...issueFields }).omit({ parentId: true });
export const projectImportSchema = z.object({
  project: importItem,
  tasks: z
    .array(
      importItem.extend({
        subtasks: z.array(importItem).max(100, "Too many subtasks").optional(),
        waitsOn: z.array(z.number().int().min(0)).max(100).optional(),
      }),
    )
    .max(200, "Too many tasks"),
});

export const issuePatchSchema = z.object({
  type: issueTypeSchema.optional(),
  title: title.optional(),
  ...issueFields,
});

export const idSchema = id;
export const nullableIdSchema = id.nullable();

const roomName = text("Room name", 100).trim().min(1, "Room name is required");
const color = z
  .string()
  .regex(/^#[0-9a-fA-F]{6}$/, "Color must be a hex value like #2563eb")
  .or(z.literal(""))
  .nullable()
  .optional();

export const roomInputSchema = z.object({ name: roomName, color });
export const roomPatchSchema = z.object({ name: roomName.optional(), color });

// Omitted optional fields stay undefined (= unchanged on patch); the repo turns "" into null.
const vendorFields = {
  name: text("Vendor name", 100).trim().min(1, "Vendor name is required"),
  trade: optionalText("Trade", 100),
  phone: optionalText("Phone", 50),
  email: z
    .union([z.literal(""), z.email({ error: "Email must be a valid address" })])
    .nullable()
    .optional(),
  website: optionalText("Website", 500),
  notes: optionalText("Notes", 5000),
  preferredContact: z
    .enum(["call", "text", "email", "website"], { error: "Pick call, text, email or website" })
    .nullable()
    .optional(),
};

export const vendorInputSchema = z.object(vendorFields);
export const vendorPatchSchema = z.object(vendorFields).partial();

const amount = wholeNumber("Amount", 0, MAX_INT);
export const quoteInputSchema = z.object({
  issueId: id,
  vendorId: id,
  amountCents: amount,
  status: quoteStatusSchema.optional(),
  notes: optionalText("Notes", 5000),
});
export const quotePatchSchema = z.object({
  amountCents: amount.optional(),
  status: quoteStatusSchema.optional(),
  notes: optionalText("Notes", 5000),
});

export const reviewInputSchema = z.object({
  rating: wholeNumber("Rating", 1, 5),
  work: optionalText("What they did", 200),
  workDate: date("Date of the work"),
  issueId: optionalId,
  comment: optionalText("Comment", 5000),
});
