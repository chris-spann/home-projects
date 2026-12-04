// The tools Claude gets in the "Ask Claude" panel.
//  - view_photos runs on the server: it hands Claude photos on the item it asks to see.
//  - The others are SUGGESTIONS: calling one shows the household a card with an Apply button.
//    Nothing changes until someone applies it (see src/app/actions/chat.ts).
// Pure (no I/O): definitions, input validation, and card text.
import type Anthropic from "@anthropic-ai/sdk";
import { z } from "zod";
import { parseSteps } from "@/lib/domain/checklist";
import { formatCents } from "@/lib/domain/rollup";
import {
  ISSUE_STATUSES,
  PRIORITIES,
  type IssueStatus,
  type IssueType,
  type IssueWithMeta,
  type Priority,
  type ProposalChange,
  type Vendor,
} from "@/lib/types";

/** Photos Claude can look at in one view_photos call. */
export const MAX_PHOTOS_PER_VIEW = 4;

export const SUGGESTION_TOOLS = [
  "update_item",
  "add_subtasks",
  "add_note",
  "check_steps",
  "add_quote",
] as const;
export type SuggestionTool = (typeof SUGGESTION_TOOLS)[number];

const STATUS_VALUES = ISSUE_STATUSES.map((s) => s.value) as [IssueStatus, ...IssueStatus[]];
const PRIORITY_VALUES = PRIORITIES.map((p) => p.value) as [Priority, ...Priority[]];

const why = {
  type: "string",
  description: "One short sentence on why, shown on the card.",
} as const;

type Tool = Anthropic.Beta.BetaTool;

function tool(name: string, description: string, properties: object, required: string[]): Tool {
  return {
    name,
    description,
    input_schema: {
      type: "object",
      properties,
      required,
      additionalProperties: false,
    } as Tool["input_schema"],
    eager_input_streaming: true,
  };
}

const VIEW_PHOTOS = tool(
  "view_photos",
  `Look at photos attached to this item. The <photos> section of the context lists them with their ids. Photos aren't shown to you unless you call this, so call it whenever a photo could help answer (what something looks like, before/after, a receipt). Up to ${MAX_PHOTOS_PER_VIEW} per call.`,
  {
    attachment_ids: {
      type: "array",
      items: { type: "string" },
      minItems: 1,
      maxItems: MAX_PHOTOS_PER_VIEW,
      description: "Ids from the <photos> list.",
    },
  },
  ["attachment_ids"],
);

const SUGGEST =
  "This only SUGGESTS the change: the user sees a card with an Apply button, and nothing changes unless they press it. Suggest a change when the conversation shows it's true or wanted; don't make one up. One call per distinct change.";

const UPDATE_ITEM = tool(
  "update_item",
  `Suggest updating fields of the item the user is looking at, e.g. progress after they say how far they've got, or a new due date. ${SUGGEST}`,
  {
    status: { type: "string", enum: STATUS_VALUES },
    priority: { type: "string", enum: PRIORITY_VALUES },
    progress: { type: "integer", minimum: 0, maximum: 100, description: "Percent done." },
    start_date: { type: "string", description: "YYYY-MM-DD" },
    due_date: { type: "string", description: "YYYY-MM-DD" },
    est_cost_dollars: { type: "number", minimum: 0 },
    actual_cost_dollars: { type: "number", minimum: 0 },
    on_hold: { type: "boolean" },
    on_hold_reason: { type: "string" },
    why,
  },
  [],
);

const ADD_SUBTASKS = tool(
  "add_subtasks",
  `Suggest adding child items under the item the user is looking at (tasks under a project, subtasks under a task), e.g. to turn a plan into trackable steps. ${SUGGEST}`,
  {
    items: {
      type: "array",
      minItems: 1,
      maxItems: 20,
      items: {
        type: "object",
        properties: {
          title: { type: "string", description: "Short and specific, under 80 characters." },
          description: { type: "string", description: "Optional details or numbered steps." },
        },
        required: ["title"],
        additionalProperties: false,
      },
    },
    why,
  },
  ["items"],
);

const ADD_NOTE = tool(
  "add_note",
  `Suggest saving a note on this item, e.g. a measurement, a decision, or a product chosen in this conversation. ${SUGGEST}`,
  { body: { type: "string", description: "The note, written for the household." }, why },
  ["body"],
);

const CHECK_STEPS = tool(
  "check_steps",
  `Suggest ticking (or unticking) numbered steps in this item's description checklist when the user says they've done them. Step numbers are the ones in the <checklist> section. ${SUGGEST}`,
  {
    steps: { type: "array", items: { type: "integer", minimum: 1 }, minItems: 1 },
    done: { type: "boolean", description: "true to tick, false to untick." },
    why,
  },
  ["steps", "done"],
);

const ADD_QUOTE = tool(
  "add_quote",
  `Suggest recording a contractor's quote on this item when the user tells you about one. The contractor must be in the <contractors> list. ${SUGGEST}`,
  {
    vendor_id: { type: "string", description: "Id from the <contractors> list." },
    amount_dollars: { type: "number", minimum: 0 },
    notes: { type: "string", description: "What the quote covers." },
    why,
  },
  ["vendor_id", "amount_dollars"],
);

/** The tools offered on a page for this kind of item (subtasks can't have children). */
export function chatTools(type: IssueType): Tool[] {
  const tools = [VIEW_PHOTOS, UPDATE_ITEM, ADD_NOTE, CHECK_STEPS, ADD_QUOTE];
  if (type !== "subtask") tools.splice(2, 0, ADD_SUBTASKS);
  return tools;
}

export function isSuggestionTool(name: string): name is SuggestionTool {
  return (SUGGESTION_TOOLS as readonly string[]).includes(name);
}

// ---- Validating what Claude sends -------------------------------------------------------------

const isoDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Dates must be YYYY-MM-DD");
const dollars = z.number().min(0).max(10_000_000);
const toCents = (d: number) => Math.round(d * 100);
const whyText = z.string().trim().max(300).optional();

const schemas = {
  view_photos: z.object({
    attachment_ids: z.array(z.string()).min(1).max(MAX_PHOTOS_PER_VIEW),
  }),
  update_item: z.object({
    status: z.enum(STATUS_VALUES).optional(),
    priority: z.enum(PRIORITY_VALUES).optional(),
    progress: z.number().int().min(0).max(100).optional(),
    start_date: isoDate.optional(),
    due_date: isoDate.optional(),
    est_cost_dollars: dollars.optional(),
    actual_cost_dollars: dollars.optional(),
    on_hold: z.boolean().optional(),
    on_hold_reason: z.string().trim().max(500).optional(),
    why: whyText,
  }),
  add_subtasks: z.object({
    items: z
      .array(
        z.object({
          title: z.string().trim().min(1).max(200),
          description: z.string().trim().max(20_000).optional(),
        }),
      )
      .min(1)
      .max(20),
    why: whyText,
  }),
  add_note: z.object({ body: z.string().trim().min(1).max(20_000), why: whyText }),
  check_steps: z.object({
    steps: z.array(z.number().int().min(1)).min(1).max(100),
    done: z.boolean(),
    why: whyText,
  }),
  add_quote: z.object({
    vendor_id: z.string(),
    amount_dollars: dollars,
    notes: z.string().trim().max(2_000).optional(),
    why: whyText,
  }),
};

type Parsed<T> = { ok: true; value: T } | { ok: false; error: string };

function zodError(err: z.ZodError): string {
  const i = err.issues[0];
  return `${i?.path.join(".") || "input"}: ${i?.message ?? "invalid"}`;
}

export function parseViewPhotos(input: unknown): Parsed<string[]> {
  const r = schemas.view_photos.safeParse(input);
  return r.success
    ? { ok: true, value: r.data.attachment_ids }
    : { ok: false, error: zodError(r.error) };
}

/** A suggestion tool call turned into a change to show on a card, or why it can't be. */
export function parseSuggestion(
  name: SuggestionTool,
  input: unknown,
  ctx: { issue: IssueWithMeta; vendors: Vendor[] },
): Parsed<{ change: ProposalChange; why: string | null }> {
  const fail = (error: string) => ({ ok: false as const, error });
  switch (name) {
    case "update_item": {
      const r = schemas.update_item.safeParse(input);
      if (!r.success) return fail(zodError(r.error));
      const d = r.data;
      const patch = Object.fromEntries(
        Object.entries({
          status: d.status,
          priority: d.priority,
          progress: d.progress,
          startDate: d.start_date,
          dueDate: d.due_date,
          estCostCents: d.est_cost_dollars === undefined ? undefined : toCents(d.est_cost_dollars),
          actualCostCents:
            d.actual_cost_dollars === undefined ? undefined : toCents(d.actual_cost_dollars),
          onHold: d.on_hold,
          onHoldReason: d.on_hold_reason,
        }).filter(([, v]) => v !== undefined),
      );
      if (!Object.keys(patch).length) return fail("Nothing to change: set at least one field.");
      if (ctx.issue.progressFromChildren && patch.progress !== undefined) {
        return fail("This item's progress comes from its sub-items, so it can't be set directly.");
      }
      return { ok: true, value: { change: { kind: "update_item", patch }, why: d.why ?? null } };
    }
    case "add_subtasks": {
      if (ctx.issue.type === "subtask") return fail("Subtasks can't have children.");
      const r = schemas.add_subtasks.safeParse(input);
      if (!r.success) return fail(zodError(r.error));
      const items = r.data.items.map((i) => ({
        title: i.title,
        description: i.description || null,
      }));
      return {
        ok: true,
        value: { change: { kind: "add_subtasks", items }, why: r.data.why ?? null },
      };
    }
    case "add_note": {
      const r = schemas.add_note.safeParse(input);
      if (!r.success) return fail(zodError(r.error));
      return {
        ok: true,
        value: { change: { kind: "add_note", body: r.data.body }, why: r.data.why ?? null },
      };
    }
    case "check_steps": {
      const r = schemas.check_steps.safeParse(input);
      if (!r.success) return fail(zodError(r.error));
      const count = parseSteps(ctx.issue.description).length;
      if (!count) return fail("This item's description has no numbered steps.");
      const bad = r.data.steps.filter((s) => s > count);
      if (bad.length) return fail(`There are only ${count} steps; no step ${bad.join(", ")}.`);
      const steps = [...new Set(r.data.steps)].sort((a, b) => a - b);
      return {
        ok: true,
        value: {
          change: { kind: "check_steps", steps, done: r.data.done },
          why: r.data.why ?? null,
        },
      };
    }
    case "add_quote": {
      const r = schemas.add_quote.safeParse(input);
      if (!r.success) return fail(zodError(r.error));
      const vendor = ctx.vendors.find((v) => v.id === r.data.vendor_id);
      if (!vendor) return fail("Unknown contractor id: use one from the <contractors> list.");
      return {
        ok: true,
        value: {
          change: {
            kind: "add_quote",
            vendorId: vendor.id,
            vendorName: vendor.name,
            amountCents: toCents(r.data.amount_dollars),
            notes: r.data.notes || null,
          },
          why: r.data.why ?? null,
        },
      };
    }
  }
}

// ---- Card text ---------------------------------------------------------------------------------

const label = (list: { value: string; label: string }[], v: string) =>
  list.find((x) => x.value === v)?.label ?? v;

/** A headline and detail lines for a suggestion card. */
export function describeChange(
  change: ProposalChange,
  childType: "task" | "subtask",
): { title: string; lines: string[] } {
  switch (change.kind) {
    case "update_item": {
      const p = change.patch;
      const lines = [
        p.status && `Status → ${label(ISSUE_STATUSES, p.status)}`,
        p.priority && `Priority → ${label(PRIORITIES, p.priority)}`,
        p.progress !== undefined && `Progress → ${p.progress}%`,
        p.startDate && `Start date → ${p.startDate}`,
        p.dueDate && `Due date → ${p.dueDate}`,
        p.estCostCents != null && `Estimate → ${formatCents(p.estCostCents)}`,
        p.actualCostCents != null && `Actual cost → ${formatCents(p.actualCostCents)}`,
        p.onHold !== undefined && (p.onHold ? "Put on hold" : "Take off hold"),
        p.onHoldReason && `Hold reason → ${p.onHoldReason}`,
      ].filter((x): x is string => Boolean(x));
      return { title: "Update this item", lines };
    }
    case "add_subtasks": {
      const n = change.items.length;
      return {
        title: `Add ${n} ${childType}${n === 1 ? "" : "s"}`,
        lines: change.items.map((i) => i.title),
      };
    }
    case "add_note":
      return { title: "Save a note", lines: [change.body] };
    case "check_steps": {
      const list = change.steps.join(", ");
      return {
        title: `${change.done ? "Tick" : "Untick"} step${change.steps.length === 1 ? "" : "s"} ${list}`,
        lines: [],
      };
    }
    case "add_quote":
      return {
        title: `Record a quote from ${change.vendorName}`,
        lines: [formatCents(change.amountCents), ...(change.notes ? [change.notes] : [])],
      };
  }
}
