import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import type { Db } from "@/lib/db/client";
import {
  addAttachment,
  addChatMessage,
  aiUsageSince,
  createIssue,
  createUser,
  deleteIssue,
  getChatThread,
  getHomeProfile,
  recordAiUsage,
  reopenChatProposal,
  resolveChatProposal,
  saveHomeProfile,
} from "./index";
import { EMPTY_HOME_PROFILE, type ChatProposal } from "@/lib/types";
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

  it("keep photos on questions, but only photos of the same item", async () => {
    const task = await createIssue({ type: "task", title: "Vanity" }, me);
    const other = await createIssue({ type: "task", title: "Other" }, me);
    const photo = await addAttachment(
      {
        issueId: task.id,
        s3Key: `issues/${task.id}/a.jpg`,
        filename: "a.jpg",
        contentType: "image/jpeg",
        sizeBytes: 10,
        kind: "photo",
      },
      me,
    );
    const q = await addChatMessage({
      issueId: task.id,
      role: "user",
      authorId: me,
      body: "What is this?",
      attachmentIds: [photo.id, photo.id],
    });
    expect(q.attachmentIds).toEqual([photo.id]);
    await expect(
      addChatMessage({
        issueId: other.id,
        role: "user",
        authorId: me,
        body: "And this?",
        attachmentIds: [photo.id],
      }),
    ).rejects.toThrow("Unknown photo");
  });

  it("apply or dismiss a suggestion once, recording who", async () => {
    const task = await createIssue({ type: "task", title: "Vanity" }, me);
    const suggestion: ChatProposal = {
      kind: "add_note",
      body: "Drain is 1-1/4 in",
      id: "toolu_1",
      why: null,
      status: "pending",
      resolvedByName: null,
      resolvedAt: null,
    };
    const reply = await addChatMessage({
      issueId: task.id,
      role: "assistant",
      authorId: null,
      body: "Saved it?",
      proposals: [suggestion],
    });
    const { proposal } = await resolveChatProposal(reply.id, "toolu_1", "applied", me);
    expect(proposal).toMatchObject({ status: "applied", resolvedByName: "Ann" });
    await expect(resolveChatProposal(reply.id, "toolu_1", "dismissed", me)).rejects.toThrow(
      "Ann already applied",
    );
    await reopenChatProposal(reply.id, "toolu_1");
    expect((await getChatThread(task.id))[0].proposals[0].status).toBe("pending");
    await expect(resolveChatProposal(reply.id, "nope", "applied", me)).rejects.toThrow("not found");
  });
});

describe("household settings", () => {
  it("saves and reads the home profile", async () => {
    expect(await getHomeProfile()).toEqual(EMPTY_HOME_PROFILE);
    const saved = await saveHomeProfile(
      { ...EMPTY_HOME_PROFILE, city: " Nashville ", region: "TN", country: "us", yearBuilt: 1987 },
      me,
    );
    expect(saved).toMatchObject({ city: "Nashville", country: "US", yearBuilt: 1987 });
    await saveHomeProfile({ ...saved, about: "Crawlspace" }, me);
    expect((await getHomeProfile()).about).toBe("Crawlspace");
    await expect(saveHomeProfile({ ...saved, yearBuilt: 87 }, me)).rejects.toThrow("Year built");
  });

  it("totals Claude usage since a date", async () => {
    const row = {
      issueId: null,
      userId: me,
      model: "claude-opus-5-5",
      inputTokens: 1,
      outputTokens: 1,
      cacheWriteTokens: 0,
      cacheReadTokens: 0,
      webSearches: 0,
      costMicros: 150_000,
    };
    await recordAiUsage(row);
    await recordAiUsage({ ...row, costMicros: 10_000 });
    expect(await aiUsageSince(new Date(Date.now() - 60_000))).toEqual({
      answers: 2,
      costMicros: 160_000,
    });
    expect(await aiUsageSince(new Date(Date.now() + 60_000))).toEqual({
      answers: 0,
      costMicros: 0,
    });
  });
});
