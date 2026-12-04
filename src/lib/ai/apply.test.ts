import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import type { Db } from "@/lib/db/client";
import { createIssue, createUser, createVendor, getIssueDetail, setDbForTests } from "@/lib/repo";
import { resetTestDb, setupTestDb } from "@/lib/repo/test-utils";
import type { ChatProposal, ProposalChange } from "@/lib/types";
import { applyProposal } from "./apply";

let db: Db;
let me: string;

beforeAll(async () => {
  db = await setupTestDb();
});
beforeEach(async () => {
  await resetTestDb(db);
  me = (await createUser({ email: "a@x", name: "Ann", passwordHash: "x" })).id;
});
afterAll(() => setDbForTests(null));

const proposal = (change: ProposalChange): ChatProposal => ({
  ...change,
  id: "toolu_1",
  why: null,
  status: "applied",
  resolvedByName: "Ann",
  resolvedAt: new Date().toISOString(),
});

describe("applyProposal", () => {
  it("updates the item, as the person who applied it", async () => {
    const task = await createIssue({ type: "task", title: "Vanity" }, me);
    await applyProposal(
      task.id,
      proposal({ kind: "update_item", patch: { progress: 40, dueDate: "2027-01-15" } }),
      me,
    );
    const { issue, activity } = (await getIssueDetail(task.id))!;
    expect(issue).toMatchObject({ progress: 40, dueDate: "2027-01-15", status: "in_progress" });
    expect(activity.some((a) => a.field === "progress" && a.actorId === me)).toBe(true);
  });

  it("adds subtasks under a task and tasks under a project", async () => {
    const project = await createIssue({ type: "epic", title: "Bath" }, me);
    const task = await createIssue({ type: "task", title: "Vanity", parentId: project.id }, me);
    await applyProposal(
      task.id,
      proposal({
        kind: "add_subtasks",
        items: [
          { title: "Shut off water", description: null },
          { title: "Disconnect drain", description: "1. Bucket under trap" },
        ],
      }),
      me,
    );
    await applyProposal(
      project.id,
      proposal({ kind: "add_subtasks", items: [{ title: "Regrout", description: null }] }),
      me,
    );
    const kids = (await getIssueDetail(task.id))!.children;
    expect(kids.map((k) => [k.type, k.title])).toEqual([
      ["subtask", "Shut off water"],
      ["subtask", "Disconnect drain"],
    ]);
    const tasks = (await getIssueDetail(project.id))!.children.map((k) => [k.type, k.title]);
    expect(tasks).toContainEqual(["task", "Regrout"]);
  });

  it("ticks description steps and sets progress from them", async () => {
    const task = await createIssue(
      {
        type: "task",
        title: "Dig",
        description: "STEPS\n1. Mark\n2. Call 811\n3. Dig\n4. Lay pipe",
      },
      me,
    );
    await applyProposal(task.id, proposal({ kind: "check_steps", steps: [1, 2], done: true }), me);
    const { issue } = (await getIssueDetail(task.id))!;
    expect(issue.description).toBe("STEPS\n1. [x] Mark\n2. [x] Call 811\n3. Dig\n4. Lay pipe");
    expect(issue.progress).toBe(50);
    await expect(
      applyProposal(task.id, proposal({ kind: "check_steps", steps: [9], done: true }), me),
    ).rejects.toThrow("steps have changed");
  });

  it("adds notes and quotes", async () => {
    const task = await createIssue({ type: "task", title: "Vanity" }, me);
    const vendor = await createVendor({
      name: "Pat's Plumbing",
      trade: null,
      phone: null,
      email: null,
      website: null,
      notes: null,
    });
    await applyProposal(task.id, proposal({ kind: "add_note", body: "Drain is 1-1/4 in" }), me);
    await applyProposal(
      task.id,
      proposal({
        kind: "add_quote",
        vendorId: vendor.id,
        vendorName: vendor.name,
        amountCents: 42000,
        notes: "Haul-away",
      }),
      me,
    );
    const detail = (await getIssueDetail(task.id))!;
    expect(detail.notes.map((n) => n.body)).toEqual(["Drain is 1-1/4 in"]);
    expect(detail.quotes).toMatchObject([
      { vendorId: vendor.id, amountCents: 42000, status: "pending" },
    ]);
  });
});
