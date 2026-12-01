// Rooms, vendors and quotes.
import { desc, eq, inArray } from "drizzle-orm";
import type { Db } from "@/lib/db/client";
import * as t from "@/lib/db/schema";
import type { IssueWithMeta, Quote, QuoteStatus, Room, Vendor } from "@/lib/types";
import { writeActivity, type ActivityRow } from "./activity";
import { getRepoDb, inTransaction, isUuid, nextTimestamp } from "./db";
import { NotFoundError, ValidationError } from "./errors";
import { buildMeta, loadSnapshot, toQuote, toRoom, toVendor } from "./snapshot";

const COLOR_RE = /^#[0-9a-fA-F]{6}$/;
const QUOTE_STATUSES = new Set<QuoteStatus>(["pending", "accepted", "rejected"]);
const byName = <T extends { name: string }>(a: T, b: T) =>
  a.name.localeCompare(b.name, undefined, { sensitivity: "base" });

function requireName(name: string | undefined, what: string): string {
  const n = (name ?? "").trim();
  if (!n) throw new ValidationError(`${what} name is required`);
  if (n.length > 100) throw new ValidationError(`${what} name must be at most 100 characters`);
  return n;
}

function checkColor(color: string | null | undefined): string | null {
  if (color === null || color === undefined || color === "") return null;
  if (!COLOR_RE.test(color)) throw new ValidationError("Color must be a hex value like #2563eb");
  return color.toLowerCase();
}

const optText = (v: string | null | undefined): string | null => {
  if (v === null || v === undefined) return null;
  const s = v.trim();
  return s === "" ? null : s;
};

/**
 * Clears `column` on every issue that references `id`, logging one "updated" activity row per
 * issue. Catalog deletes carry no actor, so these rows have actorId null.
 */
async function clearIssueRefs(
  tx: Db,
  column: "roomId" | "vendorId" | "assigneeId",
  id: string,
): Promise<void> {
  const col = t.issues[column];
  const affected = await tx.select({ id: t.issues.id }).from(t.issues).where(eq(col, id));
  if (affected.length === 0) return;
  await tx
    .update(t.issues)
    .set({ [column]: null, updatedAt: nextTimestamp() })
    .where(eq(col, id));
  await writeActivity(
    tx,
    affected.map((i) => ({
      issueId: i.id,
      actorId: null,
      action: "updated" as const,
      field: column,
      oldValue: id,
      newValue: null,
    })),
  );
}

// ---- Rooms ----

export async function listRooms(): Promise<Room[]> {
  const db = await getRepoDb();
  return (await db.select().from(t.rooms)).map(toRoom).sort(byName);
}

export async function createRoom(input: { name: string; color?: string | null }): Promise<Room> {
  const room: Room = {
    id: crypto.randomUUID(),
    name: requireName(input.name, "Room"),
    color: checkColor(input.color),
  };
  const db = await getRepoDb();
  await db.insert(t.rooms).values({ ...room, createdAt: nextTimestamp() });
  return room;
}

export async function updateRoom(
  id: string,
  patch: { name?: string; color?: string | null },
): Promise<Room> {
  const db = await getRepoDb();
  const [row] = isUuid(id) ? await db.select().from(t.rooms).where(eq(t.rooms.id, id)) : [];
  if (!row) throw new NotFoundError("Room not found");
  const room: Room = {
    id,
    name: patch.name !== undefined ? requireName(patch.name, "Room") : row.name,
    color: patch.color !== undefined ? checkColor(patch.color) : row.color,
  };
  await db.update(t.rooms).set({ name: room.name, color: room.color }).where(eq(t.rooms.id, id));
  return room;
}

/** Clears roomId on issues that used it. */
export async function deleteRoom(id: string): Promise<void> {
  if (!isUuid(id)) throw new NotFoundError("Room not found");
  await inTransaction(async (tx) => {
    const [row] = await tx.select().from(t.rooms).where(eq(t.rooms.id, id));
    if (!row) throw new NotFoundError("Room not found");
    await clearIssueRefs(tx, "roomId", id);
    await tx.delete(t.rooms).where(eq(t.rooms.id, id));
  });
}

// ---- Vendors ----

// preferredContact is optional so older callers (and the seed) needn't pass it.
type VendorInput = Omit<Vendor, "id" | "preferredContact"> &
  Partial<Pick<Vendor, "preferredContact">>;

function cleanVendor(v: VendorInput): Omit<Vendor, "id"> {
  return {
    name: requireName(v.name, "Vendor"),
    trade: optText(v.trade),
    phone: optText(v.phone),
    email: optText(v.email),
    website: optText(v.website),
    notes: optText(v.notes),
    preferredContact: v.preferredContact ?? null,
  };
}

export async function listVendors(): Promise<Vendor[]> {
  const db = await getRepoDb();
  return (await db.select().from(t.vendors)).map(toVendor).sort(byName);
}

export async function getVendor(
  id: string,
): Promise<{ vendor: Vendor; quotes: Quote[]; issues: IssueWithMeta[] } | null> {
  if (!isUuid(id)) return null;
  const db = await getRepoDb();
  const snap = await loadSnapshot(db);
  const vendor = snap.vendors.get(id);
  if (!vendor) return null;
  const quoteRows = await db
    .select()
    .from(t.quotes)
    .where(eq(t.quotes.vendorId, id))
    .orderBy(desc(t.quotes.createdAt));
  return {
    vendor,
    quotes: quoteRows.map((q) => toQuote(q, vendor.name)),
    // Tasks they're hired for, or assigned to.
    issues: [...buildMeta(snap).values()].filter((i) => i.vendorId === id || i.assigneeId === id),
  };
}

export async function createVendor(input: VendorInput): Promise<Vendor> {
  const vendor: Vendor = { id: crypto.randomUUID(), ...cleanVendor(input) };
  const db = await getRepoDb();
  const now = nextTimestamp();
  await db.insert(t.vendors).values({ ...vendor, createdAt: now, updatedAt: now });
  return vendor;
}

export async function updateVendor(id: string, patch: Partial<VendorInput>): Promise<Vendor> {
  const db = await getRepoDb();
  const [row] = isUuid(id) ? await db.select().from(t.vendors).where(eq(t.vendors.id, id)) : [];
  if (!row) throw new NotFoundError("Vendor not found");
  const current = toVendor(row);
  const merged = { ...current } as VendorInput & { id: string };
  for (const k of [
    "name",
    "trade",
    "phone",
    "email",
    "website",
    "notes",
    "preferredContact",
  ] as const) {
    const v = patch[k];
    if (v !== undefined) (merged as Record<string, unknown>)[k] = v;
  }
  const vendor: Vendor = { id, ...cleanVendor(merged) };
  const { id: _id, ...values } = vendor;
  void _id;
  await db
    .update(t.vendors)
    .set({ ...values, updatedAt: nextTimestamp() })
    .where(eq(t.vendors.id, id));
  return vendor;
}

/** Clears vendorId on issues; deletes the vendor's quotes. */
export async function deleteVendor(id: string): Promise<void> {
  if (!isUuid(id)) throw new NotFoundError("Vendor not found");
  await inTransaction(async (tx) => {
    const [row] = await tx.select().from(t.vendors).where(eq(t.vendors.id, id));
    if (!row) throw new NotFoundError("Vendor not found");
    await clearIssueRefs(tx, "vendorId", id);
    await clearIssueRefs(tx, "assigneeId", id); // contractors can be assignees too
    const quoteRows = await tx.select().from(t.quotes).where(eq(t.quotes.vendorId, id));
    if (quoteRows.length > 0) {
      await tx.delete(t.quotes).where(
        inArray(
          t.quotes.id,
          quoteRows.map((q) => q.id),
        ),
      );
      await writeActivity(
        tx,
        quoteRows.map((q) => ({
          issueId: q.issueId,
          actorId: null,
          action: "quote_updated" as const,
          field: "status",
          oldValue: q.status,
          newValue: "deleted",
        })),
      );
    }
    await tx.delete(t.vendorReviews).where(eq(t.vendorReviews.vendorId, id));
    await tx.delete(t.vendorNotes).where(eq(t.vendorNotes.vendorId, id));
    await tx.delete(t.vendors).where(eq(t.vendors.id, id));
  });
}

// ---- Quotes ----

function checkAmount(amountCents: number): number {
  if (!Number.isInteger(amountCents) || amountCents < 0) {
    throw new ValidationError("Quote amount must be a whole number of cents, at least 0");
  }
  return amountCents;
}

function checkQuoteStatus(status: QuoteStatus): QuoteStatus {
  if (!QUOTE_STATUSES.has(status)) throw new ValidationError(`Unknown quote status "${status}"`);
  return status;
}

/**
 * When a quote is accepted, point the issue at that vendor and (if it has no estimate yet) use
 * the quote amount as the estimate. Returns activity rows for those issue changes.
 */
async function applyAcceptedQuote(
  tx: Db,
  quote: { issueId: string; vendorId: string; amountCents: number },
  actorId: string,
): Promise<ActivityRow[]> {
  const [issue] = await tx.select().from(t.issues).where(eq(t.issues.id, quote.issueId));
  if (!issue) return [];
  const set: { vendorId?: string; estCostCents?: number } = {};
  const rows: ActivityRow[] = [];
  if (issue.vendorId !== quote.vendorId) {
    set.vendorId = quote.vendorId;
    rows.push({
      issueId: issue.id,
      actorId,
      action: "updated",
      field: "vendorId",
      oldValue: issue.vendorId,
      newValue: quote.vendorId,
    });
  }
  if (issue.estCostCents === null) {
    set.estCostCents = quote.amountCents;
    rows.push({
      issueId: issue.id,
      actorId,
      action: "updated",
      field: "estCostCents",
      oldValue: null,
      newValue: String(quote.amountCents),
    });
  }
  if (rows.length > 0) {
    await tx
      .update(t.issues)
      .set({ ...set, updatedAt: nextTimestamp() })
      .where(eq(t.issues.id, issue.id));
  }
  return rows;
}

export async function addQuote(
  input: {
    issueId: string;
    vendorId: string;
    amountCents: number;
    status?: QuoteStatus;
    notes?: string | null;
  },
  actorId: string,
): Promise<Quote> {
  return inTransaction(async (tx) => {
    const [issue] = isUuid(input.issueId)
      ? await tx.select({ id: t.issues.id }).from(t.issues).where(eq(t.issues.id, input.issueId))
      : [];
    if (!issue) throw new ValidationError("Task not found");
    const [vendor] = isUuid(input.vendorId)
      ? await tx.select().from(t.vendors).where(eq(t.vendors.id, input.vendorId))
      : [];
    if (!vendor) throw new ValidationError("Vendor not found");

    const createdAt = nextTimestamp();
    const row = {
      id: crypto.randomUUID(),
      issueId: input.issueId,
      vendorId: input.vendorId,
      amountCents: checkAmount(input.amountCents),
      status: checkQuoteStatus(input.status ?? "pending"),
      notes: optText(input.notes),
      createdAt,
    };
    await tx.insert(t.quotes).values(row);
    const rows: ActivityRow[] = [
      {
        issueId: row.issueId,
        actorId,
        action: "quote_added",
        field: "amountCents",
        newValue: String(row.amountCents),
      },
    ];
    if (row.status === "accepted") rows.push(...(await applyAcceptedQuote(tx, row, actorId)));
    await writeActivity(tx, rows);
    return toQuote(row, vendor.name);
  });
}

/** Accepting a quote sets the issue's vendorId and (if empty) estCostCents. */
export async function updateQuote(
  id: string,
  patch: { amountCents?: number; status?: QuoteStatus; notes?: string | null },
  actorId: string,
): Promise<Quote> {
  return inTransaction(async (tx) => {
    const [row] = isUuid(id) ? await tx.select().from(t.quotes).where(eq(t.quotes.id, id)) : [];
    if (!row) throw new NotFoundError("Quote not found");
    const [vendor] = await tx
      .select({ name: t.vendors.name })
      .from(t.vendors)
      .where(eq(t.vendors.id, row.vendorId));
    const vendorName = vendor?.name ?? "Unknown vendor";

    const next = {
      ...row,
      amountCents:
        patch.amountCents !== undefined ? checkAmount(patch.amountCents) : row.amountCents,
      status: patch.status !== undefined ? checkQuoteStatus(patch.status) : row.status,
      notes: patch.notes !== undefined ? optText(patch.notes) : row.notes,
    };
    const rows: ActivityRow[] = [];
    if (next.amountCents !== row.amountCents) {
      rows.push({
        issueId: row.issueId,
        actorId,
        action: "quote_updated",
        field: "amountCents",
        oldValue: String(row.amountCents),
        newValue: String(next.amountCents),
      });
    }
    if (next.status !== row.status) {
      rows.push({
        issueId: row.issueId,
        actorId,
        action: "quote_updated",
        field: "status",
        oldValue: row.status,
        newValue: next.status,
      });
    }
    if (next.notes !== row.notes) {
      rows.push({
        issueId: row.issueId,
        actorId,
        action: "quote_updated",
        field: "notes",
        oldValue: row.notes,
        newValue: next.notes,
      });
    }
    if (rows.length === 0) return toQuote(row, vendorName);

    await tx
      .update(t.quotes)
      .set({ amountCents: next.amountCents, status: next.status, notes: next.notes })
      .where(eq(t.quotes.id, id));
    if (next.status === "accepted" && row.status !== "accepted") {
      rows.push(...(await applyAcceptedQuote(tx, next, actorId)));
    }
    await writeActivity(tx, rows);
    return toQuote(next, vendorName);
  });
}

export async function deleteQuote(id: string, actorId: string): Promise<void> {
  if (!isUuid(id)) throw new NotFoundError("Quote not found");
  await inTransaction(async (tx) => {
    const [row] = await tx.select().from(t.quotes).where(eq(t.quotes.id, id));
    if (!row) throw new NotFoundError("Quote not found");
    await tx.delete(t.quotes).where(eq(t.quotes.id, id));
    // No "quote_removed" action exists; record it as a status change to "deleted".
    await writeActivity(tx, [
      {
        issueId: row.issueId,
        actorId,
        action: "quote_updated",
        field: "status",
        oldValue: row.status,
        newValue: "deleted",
      },
    ]);
  });
}
