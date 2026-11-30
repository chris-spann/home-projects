import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import type { Db } from "@/lib/db/client";
import { setDbForTests } from "./db";
import { getUserSetting, setUserSetting } from "./settings";
import { resetTestDb, setupTestDb } from "./test-utils";

const A = "11111111-1111-4111-8111-111111111111";
const B = "22222222-2222-4222-8222-222222222222";
let db: Db;

beforeAll(async () => {
  db = await setupTestDb();
});
beforeEach(() => resetTestDb(db));
afterAll(() => setDbForTests(null));

describe("user settings", () => {
  it("returns null when unset, then stores and overwrites per user", async () => {
    expect(await getUserSetting(A, "k")).toBeNull();
    await setUserSetting(A, "k", "one");
    await setUserSetting(B, "k", "other");
    await setUserSetting(A, "k", "two");
    expect(await getUserSetting(A, "k")).toBe("two");
    expect(await getUserSetting(B, "k")).toBe("other");
  });
});
