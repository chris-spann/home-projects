import { randomUUID } from "node:crypto";
import { and, asc, desc, eq, inArray, isNotNull } from "drizzle-orm";
import type { Db } from "@/lib/db/client";
import * as t from "@/lib/db/schema";
import {
  checkNewLink,
  ancestorsOf,
  buildNextInstance,
  descendantIdsOf,
  diffIssue,
  isClosed,
  isOpen,
  localDateString,
  matchesFilter,
  rankAtEnd,
  rankBetween,
  TRACKED_FIELDS,
  validateChildrenForType,
  validateParent,
} from "@/lib/domain";
import { scopedLogger } from "@/lib/logger";
import { slugify } from "@/lib/routes";
import {
  ISSUE_STATUSES,
  ISSUE_TYPES,
  issueKey,
  PRIORITIES,
  type Issue,
  type IssueDetail,
  type IssueFilter,
  type IssueInput,
  type IssueLink,
  type IssuePatch,
  type IssueWithMeta,
  type RecurrenceAnchor,
} from "@/lib/types";
import { issueActivity, writeActivity, type ActivityRow } from "./activity";
import { getRepoDb, inTransaction, isUuid, nextTimestamp } from "./db";
import { NotFoundError, ValidationError } from "./errors";
import { listNotesFor } from "./notes";
import { syncStatusAndProgress } from "@/lib/domain/progress";
import { planStatusSync, type SyncTriggers } from "@/lib/domain/status-sync";
import {
  buildMeta,
  issueValues,
  loadSnapshot,
  toAttachment,
  toQuote,
  type Snapshot,
} from "./snapshot";

const log = scopedLogger("repo");

const TYPES = new Set(ISSUE_TYPES.map((x) => x.value));
const STATUSES = new Set(ISSUE_STATUSES.map((x) => x.value));
const PRIORITY_SET = new Set(PRIORITIES.map((x) => x.value));
const ANCHORS = new Set<RecurrenceAnchor>(["completion", "due"]);
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const MAX_TITLE = 200;
const MAX_RECURRENCE_DAYS = 3650;
const MAX_INT = 2_147_483_647; // Postgres integer columns

// ---------------------------------------------------------------------------------------------
// Reads

/** Every IssueFilter field is supported; see matchesFilter for semantics. Sorted by rank. */
export async function listIssues(filter?: IssueFilter): Promise<IssueWithMeta[]> {
  const snap = await loadSnapshot(await getRepoDb());
  return [...buildMeta(snap).values()].filter((i) => matchesFilter(i, filter));
}

export async function getIssueDetail(id: string): Promise<IssueDetail | null> {
  if (!isUuid(id)) return null;
  const db = await getRepoDb();
  const snap = await loadSnapshot(db);
  const meta = buildMeta(snap);
  const issue = meta.get(id);
  if (!issue) return null;

  const pick = (ids: string[]) =>
    ids.map((x) => meta.get(x)).filter((x): x is IssueWithMeta => x !== undefined);
  const links = snap.links.filter((l) => l.sourceId === id || l.targetId === id);
  const blocks = links.filter((l) => l.type === "blocks");
  const related = links.filter((l) => l.type === "relates");

  const [quoteRows, attachmentRows, activity, notes] = await Promise.all([
    db.select().from(t.quotes).where(eq(t.quotes.issueId, id)).orderBy(asc(t.quotes.createdAt)),
    db
      .select()
      .from(t.attachments)
      .where(eq(t.attachments.issueId, id))
      .orderBy(asc(t.attachments.createdAt)),
    issueActivity(db, id, snap.userNames),
    listNotesFor(db, id, snap.userNames),
  ]);

  return {
    issue,
    parent: issue.parentId ? (meta.get(issue.parentId) ?? null) : null,
    ancestors: ancestorsOf(id, meta),
    children: [...meta.values()].filter((i) => i.parentId === id),
    blockedBy: pick(blocks.filter((l) => l.targetId === id).map((l) => l.sourceId)),
    blocks: pick(blocks.filter((l) => l.sourceId === id).map((l) => l.targetId)),
    related: pick(related.map((l) => (l.sourceId === id ? l.targetId : l.sourceId))),
    links,
    notes,
    quotes: quoteRows.map((q) =>
      toQuote(q, snap.vendors.get(q.vendorId)?.name ?? "Unknown vendor"),
    ),
    attachments: attachmentRows.map(toAttachment),
    activity,
  };
}

/**
 * Which project a /projects/<segment> URL means. The segment is a project's current slug (its
 * name) or, for links made before a rename, one of its old names from the title history; then
 * `slug` is the current one so the caller can redirect. Null when nothing matches.
 */
export async function resolveProjectSlug(
  segment: string,
): Promise<{ id: string; slug: string } | null> {
  const db = await getRepoDb();
  const projects = [...buildMeta(await loadSnapshot(db)).values()].filter(
    (i) => i.type === "epic" && i.slug,
  );
  const current = projects.find((p) => p.slug === segment);
  if (current) return { id: current.id, slug: current.slug! };

  const byId = new Map(projects.map((p) => [p.id, p]));
  if (byId.size === 0) return null;
  const renames = await db
    .select({ issueId: t.activity.issueId, oldValue: t.activity.oldValue })
    .from(t.activity)
    .where(
      and(
        eq(t.activity.field, "title"),
        isNotNull(t.activity.oldValue),
        inArray(t.activity.issueId, [...byId.keys()]),
      ),
    )
    .orderBy(desc(t.activity.at));
  for (const r of renames) {
    const p = byId.get(r.issueId)!;
    const old = slugify(r.oldValue!);
    // Old links may carry the plain name or the name with the key that de-duplicated it.
    if (old && (segment === old || segment === `${old}-${p.key}`)) {
      return { id: p.id, slug: p.slug! };
    }
  }
  return null;
}

/** A project's current URL slug (null if it isn't a project). */
export async function getProjectSlug(id: string): Promise<string | null> {
  const meta = buildMeta(await loadSnapshot(await getRepoDb())).get(id);
  return meta?.type === "epic" ? meta.slug : null;
}

/** All issues + all links, for the dependency graph. */
export async function getGraph(): Promise<{ issues: IssueWithMeta[]; links: IssueLink[] }> {
  const snap = await loadSnapshot(await getRepoDb());
  return { issues: [...buildMeta(snap).values()], links: snap.links };
}

/** Issue keys for a set of ids (e.g. to describe a CycleError path). Missing ids are omitted. */
export async function getIssueTitles(ids: string[]): Promise<Map<string, string>> {
  const valid = [...new Set(ids.filter(isUuid))];
  if (valid.length === 0) return new Map();
  const db = await getRepoDb();
  const rows = await db
    .select({ id: t.issues.id, title: t.issues.title })
    .from(t.issues)
    .where(inArray(t.issues.id, valid));
  return new Map(rows.map((r) => [r.id, r.title]));
}

// ---------------------------------------------------------------------------------------------
// Validation

function cleanText(v: string | null | undefined): string | null {
  if (v === null || v === undefined) return null;
  const s = String(v).trim();
  return s === "" ? null : s;
}

function checkDate(label: string, v: string | null): string | null {
  if (v === null) return null;
  const d = new Date(`${v}T00:00:00Z`);
  if (!DATE_RE.test(v) || Number.isNaN(d.getTime()) || d.toISOString().slice(0, 10) !== v) {
    throw new ValidationError(`${label} must be a valid date (YYYY-MM-DD)`);
  }
  return v;
}

function checkCount(label: string, v: number | null, max = MAX_INT): number | null {
  if (v === null) return null;
  if (!Number.isInteger(v) || v < 0 || v > max) {
    throw new ValidationError(`${label} must be a whole number of at least 0`);
  }
  return v;
}

/** Normalizes and validates a full issue state against the household snapshot. */
function cleanIssue(draft: Issue, snap: Snapshot): Issue {
  const i: Issue = { ...draft };
  const title = cleanText(i.title);
  if (!title) throw new ValidationError("Title is required");
  if (title.length > MAX_TITLE) {
    throw new ValidationError(`Title must be at most ${MAX_TITLE} characters`);
  }
  i.title = title;
  i.description = cleanText(i.description);
  if (!TYPES.has(i.type)) throw new ValidationError(`Unknown kind "${i.type}"`);
  if (!STATUSES.has(i.status)) throw new ValidationError(`Unknown status "${i.status}"`);
  if (!PRIORITY_SET.has(i.priority)) throw new ValidationError(`Unknown priority "${i.priority}"`);

  const parentError = validateParent(i, i.parentId, snap.issuesById);
  if (parentError) throw new ValidationError(parentError);
  if (i.roomId !== null && !snap.rooms.has(i.roomId)) throw new ValidationError("Room not found");
  if (i.vendorId !== null && !snap.vendors.has(i.vendorId)) {
    throw new ValidationError("Vendor not found");
  }
  // The assignee is a household member or a contractor (ids are UUIDs, so they can't collide).
  if (
    i.assigneeId !== null &&
    !snap.userNames.has(i.assigneeId) &&
    !snap.vendors.has(i.assigneeId)
  ) {
    throw new ValidationError("Assignee not found");
  }

  i.startDate = checkDate("Start date", i.startDate);
  i.dueDate = checkDate("Due date", i.dueDate);
  if (i.startDate && i.dueDate && i.startDate > i.dueDate) {
    throw new ValidationError("Start date must be on or before the due date");
  }
  i.estCostCents = checkCount("Estimated cost", i.estCostCents);
  i.actualCostCents = checkCount("Actual cost", i.actualCostCents);
  i.estDurationDays = checkCount("Estimated duration", i.estDurationDays, MAX_RECURRENCE_DAYS);

  i.onHold = Boolean(i.onHold);
  i.onHoldReason = cleanText(i.onHoldReason);

  if (i.recurrenceDays !== null) {
    if (!Number.isInteger(i.recurrenceDays) || i.recurrenceDays < 1) {
      throw new ValidationError("Repeat interval must be a whole number of days (at least 1)");
    }
    if (i.recurrenceDays > MAX_RECURRENCE_DAYS) {
      throw new ValidationError(`Repeat interval must be at most ${MAX_RECURRENCE_DAYS} days`);
    }
    if (i.recurrenceAnchor !== null && !ANCHORS.has(i.recurrenceAnchor)) {
      throw new ValidationError(`Unknown recurrence anchor "${i.recurrenceAnchor}"`);
    }
    i.recurrenceAnchor ??= "completion";
  } else {
    i.recurrenceAnchor = null;
  }
  if (i.recurrenceSeriesId !== null && !isUuid(i.recurrenceSeriesId)) {
    throw new ValidationError("Invalid recurrence series id");
  }
  return i;
}

function maxKey(snap: Snapshot): number {
  let max = 0;
  for (const i of snap.issues) if (i.key > max) max = i.key;
  return max;
}

const actor = (actorId: string) => (isUuid(actorId) ? actorId : null);

// ---------------------------------------------------------------------------------------------
// Mutations

export async function createIssue(input: IssueInput, actorId: string): Promise<Issue> {
  return inTransaction(async (tx) => {
    const snap = await loadSnapshot(tx);
    const created = await insertIssue(tx, snap, input, actorId);
    await applyStatusSync(tx, snap, { recheck: [created.parentId] }, actorId);
    log.debug(`created ${issueKey(created.key)}`, { id: created.id, type: created.type });
    return created;
  });
}

async function insertIssue(
  tx: Db,
  snap: Snapshot,
  input: IssueInput,
  actorId: string,
  extraActivity: (issue: Issue) => ActivityRow[] = () => [],
): Promise<Issue> {
  const now = nextTimestamp().toISOString();
  const status = input.status ?? "todo";
  const draft: Issue = {
    id: randomUUID(),
    key: maxKey(snap) + 1,
    type: input.type,
    parentId: input.parentId ?? null,
    title: input.title,
    description: input.description ?? null,
    status,
    priority: input.priority ?? "medium",
    rank: rankAtEnd(snap.issues.map((i) => i.rank)),
    roomId: input.roomId ?? null,
    vendorId: input.vendorId ?? null,
    assigneeId: input.assigneeId ?? null,
    startDate: input.startDate ?? null,
    dueDate: input.dueDate ?? null,
    estCostCents: input.estCostCents ?? null,
    actualCostCents: input.actualCostCents ?? null,
    estDurationDays: input.estDurationDays ?? null,
    progress: status === "done" ? 100 : (input.progress ?? null),
    onHold: input.onHold ?? false,
    onHoldReason: input.onHoldReason ?? null,
    recurrenceDays: input.recurrenceDays ?? null,
    recurrenceAnchor: input.recurrenceAnchor ?? null,
    recurrenceSeriesId: input.recurrenceSeriesId ?? null,
    createdBy: actor(actorId),
    completedAt: STATUSES.has(status) && isClosed(status) ? now : null,
    createdAt: now,
    updatedAt: now,
  };
  const issue = cleanIssue(draft, snap);
  await tx.insert(t.issues).values(issueValues(issue));
  await writeActivity(tx, [
    { issueId: issue.id, actorId, action: "created", newValue: issue.title },
    ...extraActivity(issue),
  ]);
  // Keep the snapshot current for follow-on work in the same transaction.
  snap.issues.push(issue);
  snap.issuesById.set(issue.id, issue);
  return issue;
}

type ItemInput = Omit<IssueInput, "type" | "parentId">;

/** A whole project in one go: the project, its tasks (optionally with subtasks), and
 *  "waits on" links between tasks, given as indexes into `tasks`. */
export interface ProjectImport {
  project: ItemInput;
  tasks: (ItemInput & { subtasks?: ItemInput[]; waitsOn?: number[] })[];
}

/** Creates everything in one transaction: any bad input and nothing is saved. */
export async function createProject(
  input: ProjectImport,
  actorId: string,
): Promise<{ project: Issue; tasks: Issue[] }> {
  return inTransaction(async (tx) => {
    const snap = await loadSnapshot(tx);
    const project = await insertIssue(tx, snap, { ...input.project, type: "epic" }, actorId);
    const tasks: Issue[] = [];
    for (const { subtasks = [], waitsOn: _w, ...task } of input.tasks) {
      void _w;
      const created = await insertIssue(
        tx,
        snap,
        { ...task, type: "task", parentId: project.id },
        actorId,
      );
      tasks.push(created);
      for (const sub of subtasks) {
        await insertIssue(tx, snap, { ...sub, type: "subtask", parentId: created.id }, actorId);
      }
    }
    for (const [i, task] of input.tasks.entries()) {
      for (const j of task.waitsOn ?? []) {
        const blocker = tasks[j];
        if (!blocker)
          throw new ValidationError(
            `Task ${i + 1} waits on task ${j + 1}, which isn't in the list`,
          );
        const check = checkNewLink(snap.links, blocker.id, tasks[i].id, "blocks");
        if (!check.ok) {
          throw new ValidationError(
            check.reason === "duplicate"
              ? `Task ${i + 1} lists task ${j + 1} twice`
              : `Task ${i + 1} can't wait on task ${j + 1}: that would make a loop`,
          );
        }
        const link = {
          id: randomUUID(),
          sourceId: blocker.id,
          targetId: tasks[i].id,
          type: "blocks" as const,
        };
        await tx.insert(t.issueLinks).values({ ...link, createdAt: nextTimestamp() });
        snap.links.push(link);
        await writeActivity(tx, [
          {
            issueId: link.sourceId,
            actorId,
            action: "link_added",
            field: "blocks",
            newValue: link.targetId,
          },
          {
            issueId: link.targetId,
            actorId,
            action: "link_added",
            field: "blocks",
            newValue: link.sourceId,
          },
        ]);
      }
    }
    // Starts consistent even if some items arrive already started or done.
    await applyStatusSync(
      tx,
      snap,
      { recheck: tasks.map((x) => x.id).concat(project.id) },
      actorId,
    );
    return { project: snap.issuesById.get(project.id) ?? project, tasks };
  });
}

/** Moving to done/wont_do sets completedAt; moving to done with recurrenceDays creates the next instance. */
export async function updateIssue(id: string, patch: IssuePatch, actorId: string): Promise<Issue> {
  return inTransaction(async (tx) => {
    const snap = await loadSnapshot(tx);
    const before = isUuid(id) ? snap.issuesById.get(id) : undefined;
    if (!before) throw new NotFoundError("Task not found");

    // Apply only known, user-editable fields; undefined means "leave as is".
    const draft: Issue = { ...before };
    const editable = draft as unknown as Record<string, unknown>;
    for (const field of TRACKED_FIELDS) {
      const value = (patch as Record<string, unknown>)[field];
      if (value !== undefined) editable[field] = value;
    }
    if (patch.onHold === false && patch.onHoldReason === undefined) draft.onHoldReason = null;
    Object.assign(draft, syncStatusAndProgress(before, patch));

    const next = cleanIssue(draft, snap);
    if (next.type !== before.type) {
      const children = snap.issues.filter((i) => i.parentId === id);
      const childError = validateChildrenForType(next.type, children);
      if (childError) throw new ValidationError(childError);
    }

    const changes = diffIssue(before, next);
    if (changes.length === 0) return before;

    const now = nextTimestamp();
    if (isClosed(next.status) && !isClosed(before.status)) next.completedAt = now.toISOString();
    if (!isClosed(next.status)) next.completedAt = null;
    next.updatedAt = now.toISOString();

    const becameDone = before.status !== "done" && next.status === "done";
    const recurs = becameDone && next.recurrenceDays !== null;
    const spawn = recurs && !hasOpenSibling(snap, next);
    if (spawn) next.recurrenceSeriesId ??= next.id;

    await tx.update(t.issues).set(issueValues(next)).where(eq(t.issues.id, id));
    await writeActivity(
      tx,
      changes.map((c) => ({ issueId: id, actorId, action: "updated" as const, ...c })),
    );
    snap.issuesById.set(id, next);
    snap.issues = snap.issues.map((i) => (i.id === id ? next : i));

    if (spawn) await spawnNextInstance(tx, snap, next, actorId, now);
    else if (recurs)
      log.info(`${issueKey(next.key)} done; next instance already open, not recurring`);

    // Keep the project → task → subtask tree in step (see domain/status-sync.ts).
    const statusChanged = before.status !== next.status;
    const parentChanged = before.parentId !== next.parentId;
    const recheck = spawn ? [next.parentId] : [];
    if (statusChanged || parentChanged) recheck.push(before.parentId, next.parentId);
    await applyStatusSync(tx, snap, { cascadeFrom: statusChanged ? [id] : [], recheck }, actorId);
    return snap.issuesById.get(id) ?? next;
  });
}

/** True if another open issue already exists in this task's recurrence series. */
function hasOpenSibling(snap: Snapshot, issue: Issue): boolean {
  const series = issue.recurrenceSeriesId ?? issue.id;
  return snap.issues.some(
    (i) =>
      i.id !== issue.id && (i.recurrenceSeriesId === series || i.id === series) && isOpen(i.status),
  );
}

/**
 * Applies planStatusSync's changes: each issue's status (and its slider/completedAt to match),
 * an activity row saying it happened automatically, and the in-memory snapshot. Issues that
 * become Done this way and repeat get their next instance, which may reopen the parent again.
 */
async function applyStatusSync(
  tx: Db,
  snap: Snapshot,
  triggers: SyncTriggers,
  actorId: string,
  depth = 0,
): Promise<void> {
  const plan = planStatusSync(snap.issues, triggers);
  if (plan.length === 0) return;
  const now = nextTimestamp();
  const rows: ActivityRow[] = [];
  const toRepeat: Issue[] = [];
  for (const c of plan) {
    const cur = snap.issuesById.get(c.id);
    if (!cur) continue;
    const next: Issue = { ...cur, ...syncStatusAndProgress(cur, { status: c.to }) };
    if (isClosed(c.to) && !isClosed(cur.status)) next.completedAt = now.toISOString();
    if (!isClosed(c.to)) next.completedAt = null;
    next.updatedAt = now.toISOString();
    await tx.update(t.issues).set(issueValues(next)).where(eq(t.issues.id, c.id));
    snap.issuesById.set(c.id, next);
    snap.issues = snap.issues.map((i) => (i.id === c.id ? next : i));
    rows.push({
      issueId: c.id,
      actorId,
      action: "status_synced",
      field: "status",
      oldValue: c.from,
      newValue: c.to,
    });
    // Bulk-closing a project shouldn't spawn chores; finishing a repeating task's subtasks should.
    if (c.reason === "up" && c.to === "done" && next.recurrenceDays !== null) toRepeat.push(next);
  }
  await writeActivity(tx, rows);
  log.debug("status sync", { changes: plan.length });

  if (depth > 3) return; // a repeat can reopen its parent once; never loop
  for (const done of toRepeat) {
    if (hasOpenSibling(snap, done)) continue;
    done.recurrenceSeriesId ??= done.id;
    await tx
      .update(t.issues)
      .set({ recurrenceSeriesId: done.recurrenceSeriesId })
      .where(eq(t.issues.id, done.id));
    const created = await spawnNextInstance(tx, snap, done, actorId, now);
    if (created)
      await applyStatusSync(tx, snap, { recheck: [created.parentId] }, actorId, depth + 1);
  }
}

async function spawnNextInstance(
  tx: Db,
  snap: Snapshot,
  original: Issue,
  actorId: string,
  completedAt: Date,
): Promise<Issue | null> {
  const next = buildNextInstance(original, localDateString(completedAt));
  if (!next) return null;
  const originalKey = issueKey(original.key);
  const created = await insertIssue(tx, snap, next, actorId, (issue) => [
    { issueId: issue.id, actorId, action: "recurred", oldValue: original.id },
    { issueId: original.id, actorId, action: "recurred", newValue: issue.id },
  ]);
  log.info(`${originalKey} recurred as ${issueKey(created.key)}`, { dueDate: created.dueDate });
  return created;
}

/** Deletes the issue, its descendants, its links, quotes and attachment rows. Returns deleted S3 keys. */
export async function deleteIssue(
  id: string,
  actorId: string,
): Promise<{ deletedS3Keys: string[] }> {
  return inTransaction(async (tx) => {
    const snap = await loadSnapshot(tx);
    const root = isUuid(id) ? snap.issuesById.get(id) : undefined;
    if (!root) throw new NotFoundError("Task not found");

    const ids = [id, ...descendantIdsOf(id, snap.issues)];
    const doomed = new Set(ids);
    const touching = snap.links.filter((l) => doomed.has(l.sourceId) || doomed.has(l.targetId));

    const attachmentRows = await tx
      .select({ s3Key: t.attachments.s3Key })
      .from(t.attachments)
      .where(inArray(t.attachments.issueId, ids));

    if (touching.length > 0) {
      await tx.delete(t.issueLinks).where(
        inArray(
          t.issueLinks.id,
          touching.map((l) => l.id),
        ),
      );
    }
    await tx.delete(t.quotes).where(inArray(t.quotes.issueId, ids));
    await tx.delete(t.notes).where(inArray(t.notes.issueId, ids));
    await tx.delete(t.chatMessages).where(inArray(t.chatMessages.issueId, ids));
    // Reviews outlive the task; they just stop pointing at it.
    await tx
      .update(t.vendorReviews)
      .set({ issueId: null })
      .where(inArray(t.vendorReviews.issueId, ids));
    await tx.delete(t.attachments).where(inArray(t.attachments.issueId, ids));
    await tx.delete(t.issues).where(inArray(t.issues.id, ids));

    // History is append-only: keep the deleted issues' activity, add a tombstone, and note the
    // removed links on the surviving side.
    const rows: ActivityRow[] = [
      {
        issueId: id,
        actorId,
        action: "deleted",
        oldValue: root.title,
        newValue: ids.length > 1 ? `with ${ids.length - 1} item(s) inside it` : null,
      },
    ];
    for (const l of touching) {
      for (const [survivor, other] of [
        [l.sourceId, l.targetId],
        [l.targetId, l.sourceId],
      ]) {
        if (doomed.has(survivor)) continue;
        rows.push({
          issueId: survivor,
          actorId,
          action: "link_removed",
          field: l.type,
          oldValue: other,
        });
      }
    }
    await writeActivity(tx, rows);
    snap.issues = snap.issues.filter((i) => !doomed.has(i.id));
    for (const d of doomed) snap.issuesById.delete(d);
    await applyStatusSync(tx, snap, { recheck: [root.parentId] }, actorId);
    log.info(`deleted ${issueKey(root.key)}`, { issues: ids.length, links: touching.length });
    return { deletedS3Keys: attachmentRows.map((r) => r.s3Key) };
  });
}

/**
 * Reorder: place `id` between the two neighbours (either may be null = start/end).
 * With one neighbour null the issue lands directly beside the other one in the global order
 * (so filtered views like a kanban column behave); both null = end of the list.
 */
export async function moveIssue(
  id: string,
  afterId: string | null,
  beforeId: string | null,
  actorId: string,
): Promise<Issue> {
  return inTransaction(async (tx) => {
    const snap = await loadSnapshot(tx);
    const find = (x: string) => (isUuid(x) ? snap.issuesById.get(x) : undefined);
    const issue = find(id);
    if (!issue) throw new NotFoundError("Task not found");
    if (afterId === id || beforeId === id) {
      throw new ValidationError("A task can't be placed next to itself");
    }
    const after = afterId === null ? null : find(afterId);
    const before = beforeId === null ? null : find(beforeId);
    if (after === undefined || before === undefined) {
      throw new NotFoundError("Neighbouring task not found");
    }

    const others = snap.issues.filter((i) => i.id !== id).map((i) => i.rank);
    let lo = after?.rank ?? null;
    let hi = before?.rank ?? null;
    if (lo === null && hi === null) lo = others.length ? others[others.length - 1] : null;
    else if (lo === null) lo = others.filter((r) => r < hi!).at(-1) ?? null;
    else if (hi === null) hi = others.find((r) => r > lo!) ?? null;
    const rank = rankBetween(lo, hi, others);
    if (rank === issue.rank) return issue;

    const updatedAt = nextTimestamp().toISOString();
    await tx
      .update(t.issues)
      .set({ rank, updatedAt: new Date(updatedAt) })
      .where(eq(t.issues.id, id));
    await writeActivity(tx, [
      {
        issueId: id,
        actorId,
        action: "updated",
        field: "rank",
        oldValue: issue.rank,
        newValue: rank,
      },
    ]);
    return { ...issue, rank, updatedAt };
  });
}
