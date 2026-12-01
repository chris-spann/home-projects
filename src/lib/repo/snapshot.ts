// Row mapping plus the "household snapshot": every issue, link, room, vendor and user name.
// A household has at most a few hundred issues, so graph-shaped logic (blocked state, rollups,
// ancestors, cycle checks, filters) loads the snapshot and computes in TypeScript instead of
// relying on recursive SQL (which keeps us portable to Aurora DSQL).
import type { Db } from "@/lib/db/client";
import * as t from "@/lib/db/schema";
import { computeRollups, deriveBlocking, isClosed, sortByRank } from "@/lib/domain";
import { computeProgress } from "@/lib/domain/progress";
import { projectSlugs } from "@/lib/routes";
import { count } from "drizzle-orm";
import {
  type ActivityAction,
  type ActivityEntry,
  type Attachment,
  type AttachmentKind,
  type Issue,
  type IssueLink,
  type IssueStatus,
  type IssueType,
  type IssueWithMeta,
  type LinkType,
  type Priority,
  type Quote,
  type QuoteStatus,
  type RecurrenceAnchor,
  type Room,
  type Vendor,
} from "@/lib/types";

const iso = (d: Date | string | null): string | null =>
  d === null ? null : d instanceof Date ? d.toISOString() : new Date(d).toISOString();

export function toIssue(r: typeof t.issues.$inferSelect): Issue {
  return {
    id: r.id,
    key: r.key,
    type: r.type as IssueType,
    parentId: r.parentId,
    title: r.title,
    description: r.description,
    status: r.status as IssueStatus,
    priority: r.priority as Priority,
    rank: r.rank,
    roomId: r.roomId,
    vendorId: r.vendorId,
    assigneeId: r.assigneeId,
    startDate: r.startDate,
    dueDate: r.dueDate,
    estCostCents: r.estCostCents,
    actualCostCents: r.actualCostCents,
    estDurationDays: r.estDurationDays,
    progress: r.progress,
    onHold: r.onHold,
    onHoldReason: r.onHoldReason,
    recurrenceDays: r.recurrenceDays,
    recurrenceAnchor: r.recurrenceAnchor as RecurrenceAnchor | null,
    recurrenceSeriesId: r.recurrenceSeriesId,
    createdBy: r.createdBy,
    completedAt: iso(r.completedAt),
    createdAt: iso(r.createdAt)!,
    updatedAt: iso(r.updatedAt)!,
  };
}

/** Issue -> insert/update values (timestamps back to Date). */
export function issueValues(i: Issue): typeof t.issues.$inferInsert {
  return {
    ...i,
    completedAt: i.completedAt ? new Date(i.completedAt) : null,
    createdAt: new Date(i.createdAt),
    updatedAt: new Date(i.updatedAt),
  };
}

export function toLink(r: typeof t.issueLinks.$inferSelect): IssueLink {
  return { id: r.id, sourceId: r.sourceId, targetId: r.targetId, type: r.type as LinkType };
}

export function toRoom(r: typeof t.rooms.$inferSelect): Room {
  return { id: r.id, name: r.name, color: r.color };
}

export function toVendor(r: typeof t.vendors.$inferSelect): Vendor {
  return {
    id: r.id,
    name: r.name,
    trade: r.trade,
    phone: r.phone,
    email: r.email,
    website: r.website,
    notes: r.notes,
    preferredContact: r.preferredContact ?? null,
  };
}

export function toQuote(r: typeof t.quotes.$inferSelect, vendorName: string): Quote {
  return {
    id: r.id,
    issueId: r.issueId,
    vendorId: r.vendorId,
    vendorName,
    amountCents: r.amountCents,
    status: r.status as QuoteStatus,
    notes: r.notes,
    createdAt: iso(r.createdAt)!,
  };
}

export function toAttachment(r: typeof t.attachments.$inferSelect): Attachment {
  return {
    id: r.id,
    issueId: r.issueId,
    s3Key: r.s3Key,
    filename: r.filename,
    contentType: r.contentType,
    sizeBytes: r.sizeBytes,
    kind: r.kind as AttachmentKind,
    uploadedBy: r.uploadedBy,
    createdAt: iso(r.createdAt)!,
  };
}

export function toActivity(
  r: typeof t.activity.$inferSelect,
  actorName: string | null,
): ActivityEntry {
  return {
    id: r.id,
    issueId: r.issueId,
    actorId: r.actorId,
    actorName,
    action: r.action as ActivityAction,
    field: r.field,
    oldValue: r.oldValue,
    newValue: r.newValue,
    at: iso(r.at)!,
  };
}

export interface Snapshot {
  issues: Issue[];
  issuesById: Map<string, Issue>;
  links: IssueLink[];
  rooms: Map<string, Room>;
  vendors: Map<string, Vendor>;
  userNames: Map<string, string>;
  noteCounts: Map<string, number>;
}

export async function loadSnapshot(db: Db): Promise<Snapshot> {
  const [issueRows, linkRows, roomRows, vendorRows, userRows, noteRows] = await Promise.all([
    db.select().from(t.issues),
    db.select().from(t.issueLinks),
    db.select().from(t.rooms),
    db.select().from(t.vendors),
    db.select({ id: t.users.id, name: t.users.name }).from(t.users),
    db.select({ issueId: t.notes.issueId, n: count() }).from(t.notes).groupBy(t.notes.issueId),
  ]);
  const issues = sortByRank(issueRows.map(toIssue));
  return {
    issues,
    issuesById: new Map(issues.map((i) => [i.id, i])),
    links: linkRows.map(toLink),
    rooms: new Map(roomRows.map((r) => [r.id, toRoom(r)])),
    vendors: new Map(vendorRows.map((v) => [v.id, toVendor(v)])),
    userNames: new Map(userRows.map((u) => [u.id, u.name])),
    noteCounts: new Map(noteRows.map((r) => [r.issueId, Number(r.n)])),
  };
}

/** IssueWithMeta for every issue in the snapshot, keyed by id (Map iteration = rank order). */
export function buildMeta(snap: Snapshot): Map<string, IssueWithMeta> {
  const blocking = deriveBlocking(snap.issues, snap.links);
  const rollups = computeRollups(snap.issues);
  const progress = computeProgress(snap.issues);
  const slugs = projectSlugs(snap.issues.filter((i) => i.type === "epic"));
  const childCounts = new Map<string, { total: number; done: number }>();
  for (const i of snap.issues) {
    if (!i.parentId) continue;
    const c = childCounts.get(i.parentId) ?? { total: 0, done: 0 };
    c.total++;
    if (isClosed(i.status)) c.done++;
    childCounts.set(i.parentId, c);
  }
  const out = new Map<string, IssueWithMeta>();
  for (const i of snap.issues) {
    const b = blocking.get(i.id)!;
    const c = childCounts.get(i.id);
    out.set(i.id, {
      ...i,
      blocked: b.blocked,
      openBlockerIds: b.openBlockerIds,
      blockingIds: b.blockingIds,
      childCount: c?.total ?? 0,
      doneChildCount: c?.done ?? 0,
      rollup: rollups.get(i.id)!,
      progressPct: progress.get(i.id)?.pct ?? 0,
      progressFromChildren: progress.get(i.id)?.fromChildren ?? false,
      noteCount: snap.noteCounts?.get(i.id) ?? 0,
      roomName: i.roomId ? (snap.rooms.get(i.roomId)?.name ?? null) : null,
      vendorName: i.vendorId ? (snap.vendors.get(i.vendorId)?.name ?? null) : null,
      assigneeName: i.assigneeId
        ? (snap.userNames.get(i.assigneeId) ?? snap.vendors.get(i.assigneeId)?.name ?? null)
        : null,
      slug: slugs.get(i.id) ?? null,
    });
  }
  return out;
}
