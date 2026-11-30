import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import type { Db } from "@/lib/db/client";
import {
  addNote,
  createIssue,
  createUser,
  deleteIssue,
  deleteNote,
  getIssueDetail,
  listIssues,
  updateIssue,
  updateNote,
} from "./index";
import { setDbForTests } from "./db";
import { resetTestDb, setupTestDb } from "./test-utils";

let db: Db;
let me: string;
let other: string;

beforeAll(async () => {
  db = await setupTestDb();
});
beforeEach(async () => {
  await resetTestDb(db);
  me = (await createUser({ email: "a@x", name: "Ann", passwordHash: "x" })).id;
  other = (await createUser({ email: "b@x", name: "Bo", passwordHash: "x" })).id;
});
afterAll(() => setDbForTests(null));

describe("notes", () => {
  it("adds, lists newest first, counts, edits and deletes own notes", async () => {
    const issue = await createIssue({ type: "task", title: "Faucet" }, me);
    await addNote(issue.id, "  Bought a cartridge  ", me);
    await addNote(issue.id, "Water off at main", other);
    const detail = (await getIssueDetail(issue.id))!;
    expect(detail.notes.map((n) => n.body)).toEqual(["Water off at main", "Bought a cartridge"]);
    expect(detail.notes[1].authorName).toBe("Ann");
    expect(detail.issue.noteCount).toBe(2);

    const mine = detail.notes[1];
    await expect(updateNote(mine.id, "nope", other)).rejects.toThrow("your own notes");
    expect((await updateNote(mine.id, "Cartridge installed", me)).body).toBe("Cartridge installed");
    await expect(addNote(issue.id, "   ", me)).rejects.toThrow("Write something");

    await deleteNote(mine.id, me);
    expect((await getIssueDetail(issue.id))!.notes).toHaveLength(1);
  });

  it("are removed with their issue", async () => {
    const issue = await createIssue({ type: "task", title: "Gutter" }, me);
    await addNote(issue.id, "Ladder in garage", me);
    await deleteIssue(issue.id, me);
    const [row] = await listIssues();
    expect(row).toBeUndefined();
  });
});

describe("progress", () => {
  it("starts an issue when the slider moves and fills on done", async () => {
    const issue = await createIssue({ type: "task", title: "Paint" }, me);
    let next = await updateIssue(issue.id, { progress: 40 }, me);
    expect(next).toMatchObject({ progress: 40, status: "in_progress" });

    next = await updateIssue(issue.id, { status: "done" }, me);
    expect(next.progress).toBe(100);

    next = await updateIssue(issue.id, { status: "in_progress" }, me);
    expect(next.progress).toBe(90);
  });

  it("rolls children up into the parent's display progress", async () => {
    const epic = await createIssue({ type: "epic", title: "Bath" }, me);
    await createIssue({ type: "task", title: "A", parentId: epic.id, progress: 50 }, me);
    await createIssue({ type: "task", title: "B", parentId: epic.id, status: "done" }, me);
    const meta = (await listIssues()).find((i) => i.id === epic.id)!;
    expect(meta).toMatchObject({ progressPct: 75, progressFromChildren: true });
  });
});
