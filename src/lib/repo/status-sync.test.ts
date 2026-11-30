// End-to-end (repo + PGlite) proof that statuses stay in step across the project tree.
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import type { Db } from "@/lib/db/client";
import type { IssueStatus } from "@/lib/types";
import {
  createIssue,
  createUser,
  createVendor,
  deleteIssue,
  deleteVendor,
  listActivity,
  listIssues,
  updateIssue,
} from "./index";
import { setDbForTests } from "./db";
import { resetTestDb, setupTestDb } from "./test-utils";

const vendor = (name: string) => ({
  name,
  trade: null,
  phone: null,
  email: null,
  website: null,
  notes: null,
});

let db: Db;
let me: string;

beforeAll(async () => {
  db = await setupTestDb();
});
beforeEach(async () => {
  await resetTestDb(db);
  me = (await createUser({ email: "c@x", name: "Chris", passwordHash: "x" })).id;
});
afterAll(() => setDbForTests(null));

async function statuses(): Promise<Record<string, IssueStatus>> {
  return Object.fromEntries((await listIssues()).map((i) => [i.title, i.status]));
}

/** Project P with tasks A (subtasks A1, A2) and B. */
async function tree() {
  const p = await createIssue({ type: "epic", title: "P" }, me);
  const a = await createIssue({ type: "task", title: "A", parentId: p.id }, me);
  const a1 = await createIssue({ type: "subtask", title: "A1", parentId: a.id }, me);
  const a2 = await createIssue({ type: "subtask", title: "A2", parentId: a.id }, me);
  const b = await createIssue({ type: "task", title: "B", parentId: p.id }, me);
  return { p, a, a1, a2, b };
}

describe("status sync through the repo", () => {
  it("starting a subtask starts its task and project", async () => {
    const { a1 } = await tree();
    await updateIssue(a1.id, { status: "in_progress" }, me);
    expect(await statuses()).toMatchObject({
      A1: "in_progress",
      A: "in_progress",
      P: "in_progress",
    });
  });

  it("moving a subtask's progress slider does the same", async () => {
    const { a2 } = await tree();
    await updateIssue(a2.id, { progress: 25 }, me);
    expect(await statuses()).toMatchObject({
      A2: "in_progress",
      A: "in_progress",
      P: "in_progress",
    });
  });

  it("finishing every subtask finishes the task; finishing every task finishes the project", async () => {
    const { a1, a2, b } = await tree();
    await updateIssue(a1.id, { status: "done" }, me);
    expect(await statuses()).toMatchObject({ A: "in_progress", P: "in_progress" });
    await updateIssue(a2.id, { status: "done" }, me);
    expect(await statuses()).toMatchObject({ A: "done", P: "in_progress" });
    await updateIssue(b.id, { status: "wont_do" }, me);
    const s = await statuses();
    expect(s).toMatchObject({ A: "done", B: "wont_do", P: "done" });
    const project = (await listIssues()).find((i) => i.title === "P")!;
    expect(project.completedAt).not.toBeNull();
    expect(project.progressPct).toBe(100);
  });

  it("reopening a subtask reopens its finished task and project", async () => {
    const { a1, a2, b } = await tree();
    for (const x of [a1, a2, b]) await updateIssue(x.id, { status: "done" }, me);
    expect((await statuses()).P).toBe("done");
    await updateIssue(a2.id, { status: "todo" }, me);
    expect(await statuses()).toMatchObject({ A: "in_progress", P: "in_progress" });
    const project = (await listIssues()).find((i) => i.title === "P")!;
    expect(project.completedAt).toBeNull();
  });

  it("closing a project closes all of its open work", async () => {
    const { p, a1 } = await tree();
    await updateIssue(a1.id, { status: "done" }, me);
    await updateIssue(p.id, { status: "done" }, me);
    expect(await statuses()).toEqual({ P: "done", A: "done", A1: "done", A2: "done", B: "done" });
  });

  it("dropping a task drops its open subtasks and re-derives the project", async () => {
    const { a, a1, b } = await tree();
    await updateIssue(a1.id, { status: "done" }, me);
    await updateIssue(b.id, { status: "done" }, me);
    await updateIssue(a.id, { status: "wont_do" }, me);
    expect(await statuses()).toMatchObject({ A1: "done", A2: "wont_do", A: "wont_do", P: "done" });
  });

  it("adding a task to a finished project reopens it", async () => {
    const { p } = await tree();
    await updateIssue(p.id, { status: "done" }, me);
    await createIssue({ type: "task", title: "C", parentId: p.id }, me);
    expect((await statuses()).P).toBe("in_progress");
  });

  it("deleting the last open task finishes the project", async () => {
    const { a, b } = await tree();
    await updateIssue(a.id, { status: "done" }, me);
    expect((await statuses()).P).toBe("in_progress");
    await deleteIssue(b.id, me);
    expect((await statuses()).P).toBe("done");
  });

  it("moving a task between projects re-syncs both", async () => {
    const { p, b } = await tree();
    const q = await createIssue({ type: "epic", title: "Q" }, me);
    const q1 = await createIssue({ type: "task", title: "Q1", parentId: q.id }, me);
    await updateIssue(q1.id, { status: "done" }, me);
    expect((await statuses()).Q).toBe("done");
    await updateIssue(b.id, { status: "in_progress" }, me);
    await updateIssue(b.id, { parentId: q.id }, me);
    const s = await statuses();
    expect(s.Q).toBe("in_progress"); // gained open work
    expect(s.P).toBe("todo"); // nothing under P is started any more
    void p;
  });

  it("records automatic changes in the history, attributed to the person who caused them", async () => {
    const { p, a1 } = await tree();
    await updateIssue(a1.id, { status: "in_progress" }, me);
    const [entry] = await listActivity({ issueId: p.id });
    expect(entry).toMatchObject({
      action: "status_synced",
      field: "status",
      oldValue: "todo",
      newValue: "in_progress",
      actorId: me,
    });
  });

  it("a hand-set parent status is kept until something underneath changes", async () => {
    const { p, a1 } = await tree();
    await updateIssue(p.id, { status: "backlog" }, me);
    expect((await statuses()).P).toBe("backlog");
    await updateIssue(a1.id, { status: "in_progress" }, me);
    expect((await statuses()).P).toBe("in_progress");
  });

  it("an auto-finished repeating task spawns its next instance and keeps the project open", async () => {
    const p = await createIssue({ type: "epic", title: "Upkeep" }, me);
    const hvac = await createIssue(
      {
        type: "task",
        title: "HVAC service",
        parentId: p.id,
        dueDate: "2026-12-01",
        recurrenceDays: 90,
      },
      me,
    );
    const filter = await createIssue({ type: "subtask", title: "Filter", parentId: hvac.id }, me);
    await updateIssue(filter.id, { status: "done" }, me);
    const all = await listIssues();
    const hvacs = all.filter((i) => i.title === "HVAC service");
    expect(hvacs.map((i) => i.status).sort()).toEqual(["done", "todo"]);
    // The new open HVAC task keeps the project from reading as finished.
    expect(all.find((i) => i.title === "Upkeep")?.status).toBe("in_progress");
  });
});

describe("contractor assignees", () => {
  it("accepts a contractor as assignee, shows their name, and clears it if they're deleted", async () => {
    const v = await createVendor(vendor("Flow Right Plumbing"));
    const t = await createIssue({ type: "task", title: "Faucet", assigneeId: v.id }, me);
    expect((await listIssues())[0].assigneeName).toBe("Flow Right Plumbing");
    await updateIssue(t.id, { assigneeId: me }, me);
    expect((await listIssues())[0].assigneeName).toBe("Chris");
    await updateIssue(t.id, { assigneeId: v.id }, me);
    await deleteVendor(v.id);
    expect((await listIssues())[0].assigneeId).toBeNull();
  });

  it("rejects unknown assignees", async () => {
    await expect(
      createIssue(
        { type: "task", title: "X", assigneeId: "33333333-3333-4333-8333-333333333333" },
        me,
      ),
    ).rejects.toThrow("Assignee not found");
  });
});
