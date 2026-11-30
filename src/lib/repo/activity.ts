import { desc, eq } from "drizzle-orm";
import type { Db } from "@/lib/db/client";
import * as t from "@/lib/db/schema";
import type { ActivityAction, ActivityEntry } from "@/lib/types";
import { getRepoDb, isUuid, nextTimestamp } from "./db";
import { toActivity } from "./snapshot";

export interface ActivityRow {
  issueId: string;
  actorId: string | null;
  action: ActivityAction;
  field?: string | null;
  oldValue?: string | null;
  newValue?: string | null;
}

/** Appends activity rows (call inside the mutation's transaction). */
export async function writeActivity(db: Db, rows: ActivityRow[]): Promise<void> {
  if (rows.length === 0) return;
  await db.insert(t.activity).values(
    rows.map((r) => ({
      issueId: r.issueId,
      actorId: r.actorId && isUuid(r.actorId) ? r.actorId : null,
      action: r.action,
      field: r.field ?? null,
      oldValue: r.oldValue ?? null,
      newValue: r.newValue ?? null,
      at: nextTimestamp(),
    })),
  );
}

async function userNameMap(db: Db): Promise<Map<string, string>> {
  const users = await db.select({ id: t.users.id, name: t.users.name }).from(t.users);
  return new Map(users.map((u) => [u.id, u.name]));
}

/** Newest first. Default limit 100. Entries may reference issues that were since deleted. */
export async function listActivity(opts?: {
  issueId?: string;
  limit?: number;
}): Promise<ActivityEntry[]> {
  const db = await getRepoDb();
  if (opts?.issueId !== undefined && !isUuid(opts.issueId)) return [];
  const limit = Math.max(1, Math.min(opts?.limit ?? 100, 1000));
  const base = db.select().from(t.activity);
  const filtered = opts?.issueId ? base.where(eq(t.activity.issueId, opts.issueId)) : base;
  const [rows, names] = await Promise.all([
    filtered.orderBy(desc(t.activity.at), desc(t.activity.id)).limit(limit),
    userNameMap(db),
  ]);
  return rows.map((r) => toActivity(r, r.actorId ? (names.get(r.actorId) ?? null) : null));
}

/** Full history for one issue, newest first (used by getIssueDetail). */
export async function issueActivity(
  db: Db,
  issueId: string,
  userNames: Map<string, string>,
): Promise<ActivityEntry[]> {
  const rows = await db
    .select()
    .from(t.activity)
    .where(eq(t.activity.issueId, issueId))
    .orderBy(desc(t.activity.at), desc(t.activity.id));
  return rows.map((r) => toActivity(r, r.actorId ? (userNames.get(r.actorId) ?? null) : null));
}
