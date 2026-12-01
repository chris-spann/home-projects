import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";
import type { Db } from "@/lib/db/client";
import { createUser, listIssues, setDbForTests } from "@/lib/repo";
import { resetTestDb, setupTestDb } from "@/lib/repo/test-utils";
import type { User } from "@/lib/types";

const { currentUser } = vi.hoisted(() => ({ currentUser: { value: null as User | null } }));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("@/lib/auth/session", () => ({ getCurrentUser: async () => currentUser.value }));
const { POST } = await import("./route");

let db: Db;
beforeAll(async () => {
  db = await setupTestDb();
});
afterAll(() => setDbForTests(null));
beforeEach(async () => {
  await resetTestDb(db);
  currentUser.value = await createUser({ email: "c@x", name: "Chris", passwordHash: "x" });
});

const req = (body: unknown, headers: Record<string, string> = {}) =>
  new NextRequest("http://app.test/api/projects", {
    method: "POST",
    body: typeof body === "string" ? body : JSON.stringify(body),
    headers: { "content-type": "application/json", origin: "http://app.test", ...headers },
  });

const closet = {
  project: { title: "Laundry closet", description: "64in wide" },
  tasks: [
    { title: "Remove shelves" },
    { title: "Paint", waitsOn: [0] },
    { title: "Install shelves", waitsOn: [1], subtasks: [{ title: "Buy walnut" }] },
  ],
};

describe("POST /api/projects", () => {
  it("creates the project, tasks, subtasks and waits-on links", async () => {
    const res = await POST(req(closet));
    expect(res.status).toBe(201);
    const json = await res.json();
    expect(json.project.url).toBe("/projects/laundry-closet");
    expect(json.tasks.map((x: { title: string }) => x.title)).toEqual([
      "Remove shelves",
      "Paint",
      "Install shelves",
    ]);
    const all = await listIssues();
    const by = (title: string) => all.find((i) => i.title === title)!;
    expect(by("Laundry closet")).toMatchObject({ type: "epic", description: "64in wide" });
    expect(by("Paint")).toMatchObject({ parentId: json.project.id, blocked: true });
    expect(by("Remove shelves").blocked).toBe(false);
    expect(by("Buy walnut")).toMatchObject({ type: "subtask", parentId: by("Install shelves").id });
  });

  it("saves nothing when any part is invalid", async () => {
    const bad = { ...closet, tasks: [...closet.tasks, { title: "X", waitsOn: [9] }] };
    const res = await POST(req(bad));
    expect(res.status).toBe(400);
    expect((await res.json()).error).toMatch(/isn't in the list/);
    expect(await listIssues()).toEqual([]);

    const loop = {
      project: { title: "P" },
      tasks: [
        { title: "A", waitsOn: [1] },
        { title: "B", waitsOn: [0] },
      ],
    };
    expect((await POST(req(loop))).status).toBe(400);
    expect(await listIssues()).toEqual([]);

    const res2 = await POST(req({ project: { title: "" }, tasks: [] }));
    expect((await res2.json()).error).toMatch(/project.title: Title is required/);
  });

  it("refuses signed-out, non-JSON and cross-site requests", async () => {
    expect((await POST(req(closet, { origin: "https://evil.example" }))).status).toBe(403);
    expect((await POST(req(closet, { "content-type": "text/plain" }))).status).toBe(415);
    expect((await POST(req("{nope"))).status).toBe(400);
    currentUser.value = null;
    expect((await POST(req(closet))).status).toBe(401);
    expect(await listIssues()).toEqual([]);
  });
});
