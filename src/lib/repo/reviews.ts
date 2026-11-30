// Ratings of a contractor's past work. Anyone in the household can add one; only the author can
// change or remove it. A review can be about work done before the app existed (no task needed).
import { desc, eq, inArray } from "drizzle-orm";
import type { Db } from "@/lib/db/client";
import * as t from "@/lib/db/schema";
import { reviewInputSchema } from "@/lib/domain/schemas";
import type { RatingSummary, ReviewInput, VendorReview } from "@/lib/types";
import { getRepoDb, isUuid } from "./db";
import { NotFoundError, ValidationError } from "./errors";

type Row = typeof t.vendorReviews.$inferSelect;

function clean(v: string | null | undefined): string | null {
  const s = v?.trim();
  return s ? s : null;
}

async function lookups(db: Db, rows: Row[]) {
  const issueIds = [...new Set(rows.map((r) => r.issueId).filter((x): x is string => !!x))];
  const [users, issues] = await Promise.all([
    db.select({ id: t.users.id, name: t.users.name }).from(t.users),
    issueIds.length
      ? db
          .select({ id: t.issues.id, title: t.issues.title })
          .from(t.issues)
          .where(inArray(t.issues.id, issueIds))
      : Promise.resolve([] as { id: string; title: string }[]),
  ]);
  return {
    userNames: new Map(users.map((u) => [u.id, u.name])),
    issueTitles: new Map(issues.map((i) => [i.id, i.title])),
  };
}

function toReview(r: Row, l: Awaited<ReturnType<typeof lookups>>): VendorReview {
  return {
    id: r.id,
    vendorId: r.vendorId,
    authorId: r.authorId,
    authorName: l.userNames.get(r.authorId) ?? null,
    rating: r.rating,
    work: r.work,
    workDate: r.workDate,
    issueId: r.issueId,
    // A deleted task leaves the review in place, just unlinked.
    issueTitle: r.issueId ? (l.issueTitles.get(r.issueId) ?? null) : null,
    comment: r.comment,
    createdAt: r.createdAt.toISOString(),
    updatedAt: r.updatedAt.toISOString(),
  };
}

async function validate(db: Db, input: ReviewInput) {
  const parsed = reviewInputSchema.parse(input);
  const issueId = parsed.issueId ?? null;
  if (issueId) {
    const [hit] = await db
      .select({ id: t.issues.id })
      .from(t.issues)
      .where(eq(t.issues.id, issueId))
      .limit(1);
    if (!hit) throw new NotFoundError("Task not found");
  }
  return {
    rating: parsed.rating,
    work: clean(parsed.work),
    workDate: parsed.workDate ?? null,
    issueId,
    comment: clean(parsed.comment),
  };
}

async function requireVendor(db: Db, vendorId: string) {
  if (!isUuid(vendorId)) throw new NotFoundError("Contractor not found");
  const [v] = await db
    .select({ id: t.vendors.id })
    .from(t.vendors)
    .where(eq(t.vendors.id, vendorId))
    .limit(1);
  if (!v) throw new NotFoundError("Contractor not found");
}

/** Newest first. */
export async function listReviews(vendorId: string): Promise<VendorReview[]> {
  if (!isUuid(vendorId)) return [];
  const db = await getRepoDb();
  const rows = await db
    .select()
    .from(t.vendorReviews)
    .where(eq(t.vendorReviews.vendorId, vendorId))
    .orderBy(desc(t.vendorReviews.createdAt));
  const l = await lookups(db, rows);
  return rows.map((r) => toReview(r, l));
}

/** Average (one decimal) and count per contractor, for the contractors list. */
export async function ratingSummaries(): Promise<Map<string, RatingSummary>> {
  const db = await getRepoDb();
  const rows = await db
    .select({ vendorId: t.vendorReviews.vendorId, rating: t.vendorReviews.rating })
    .from(t.vendorReviews);
  return summarize(rows);
}

export function summarize(
  rows: { vendorId: string; rating: number }[],
): Map<string, RatingSummary> {
  const acc = new Map<string, { sum: number; count: number }>();
  for (const r of rows) {
    const a = acc.get(r.vendorId) ?? { sum: 0, count: 0 };
    a.sum += r.rating;
    a.count++;
    acc.set(r.vendorId, a);
  }
  return new Map(
    [...acc].map(([id, a]) => [
      id,
      { average: Math.round((a.sum / a.count) * 10) / 10, count: a.count },
    ]),
  );
}

export async function addReview(
  vendorId: string,
  input: ReviewInput,
  authorId: string,
): Promise<VendorReview> {
  const db = await getRepoDb();
  await requireVendor(db, vendorId);
  const values = await validate(db, input);
  const [row] = await db
    .insert(t.vendorReviews)
    .values({ vendorId, authorId, ...values })
    .returning();
  return toReview(row, await lookups(db, [row]));
}

async function ownReview(db: Db, id: string, actorId: string): Promise<Row> {
  if (!isUuid(id)) throw new NotFoundError("Review not found");
  const [row] = await db.select().from(t.vendorReviews).where(eq(t.vendorReviews.id, id)).limit(1);
  if (!row) throw new NotFoundError("Review not found");
  if (row.authorId !== actorId) throw new ValidationError("You can only change your own reviews");
  return row;
}

export async function updateReview(
  id: string,
  input: ReviewInput,
  actorId: string,
): Promise<VendorReview> {
  const db = await getRepoDb();
  await ownReview(db, id, actorId);
  const values = await validate(db, input);
  const [row] = await db
    .update(t.vendorReviews)
    .set({ ...values, updatedAt: new Date() })
    .where(eq(t.vendorReviews.id, id))
    .returning();
  return toReview(row, await lookups(db, [row]));
}

export async function deleteReview(id: string, actorId: string): Promise<void> {
  const db = await getRepoDb();
  await ownReview(db, id, actorId);
  await db.delete(t.vendorReviews).where(eq(t.vendorReviews.id, id));
}
