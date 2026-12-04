import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import type { Db } from "@/lib/db/client";
import { addChatMessage, createIssue, createUser, deleteIssue, getChatThread } from "./index";
import { setDbForTests } from "./db";
import { resetTestDb, setupTestDb } from "./test-utils";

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

describe("Ask Claude threads", () => {
  it("saves questions and replies in order, with names and cited sources", async () => {
    const task = await createIssue({ type: "task", title: "Vanity" }, me);
    await addChatMessage({ issueId: task.id, role: "user", authorId: me, body: "  What next?  " });
    await addChatMessage({
      issueId: task.id,
      role: "assistant",
      authorId: me, // ignored for replies
      body: "Disconnect the drain.",
      sources: [{ url: "https://example.com", title: "How-to" }],
    });
    const thread = await getChatThread(task.id);
    expect(thread.map((m) => [m.role, m.body])).toEqual([
      ["user", "What next?"],
      ["assistant", "Disconnect the drain."],
    ]);
    expect(thread[0].authorName).toBe("Ann");
    expect(thread[1].authorId).toBeNull();
    expect(thread[1].sources).toEqual([{ url: "https://example.com", title: "How-to" }]);
    expect(thread[0].sources).toEqual([]);
  });

  it("rejects empty questions, unknown issues and questions without an asker", async () => {
    const task = await createIssue({ type: "task", title: "Vanity" }, me);
    await expect(
      addChatMessage({ issueId: task.id, role: "user", authorId: me, body: "  " }),
    ).rejects.toThrow("Write something");
    await expect(
      addChatMessage({ issueId: task.id, role: "user", authorId: null, body: "Hi" }),
    ).rejects.toThrow("author");
    await expect(
      addChatMessage({
        issueId: "00000000-0000-4000-8000-000000000000",
        role: "user",
        authorId: me,
        body: "Hi",
      }),
    ).rejects.toThrow("not found");
  });

  it("go away with their issue and its sub-items", async () => {
    const task = await createIssue({ type: "task", title: "Vanity" }, me);
    const sub = await createIssue({ type: "subtask", title: "Faucet", parentId: task.id }, me);
    await addChatMessage({ issueId: sub.id, role: "user", authorId: me, body: "Which one?" });
    await deleteIssue(task.id, me);
    expect(await getChatThread(sub.id)).toEqual([]);
  });
});
