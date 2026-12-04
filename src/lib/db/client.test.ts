import { describe, expect, it } from "vitest";
import { createPgliteDb } from "./client";
import { issues } from "./schema";

describe("createPgliteDb", () => {
  // ~1 s alone, but running every migration can pass vitest's 5 s default while the whole
  // suite runs in parallel (the repo tests do the same work in beforeAll, which gets 10 s).
  it("migrates an in-memory database", { timeout: 20_000 }, async () => {
    const db = await createPgliteDb();
    const rows = await db.select().from(issues);
    expect(rows).toEqual([]);
  });
});
