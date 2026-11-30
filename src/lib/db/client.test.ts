import { describe, expect, it } from "vitest";
import { createPgliteDb } from "./client";
import { issues } from "./schema";

describe("createPgliteDb", () => {
  it("migrates an in-memory database", async () => {
    const db = await createPgliteDb();
    const rows = await db.select().from(issues);
    expect(rows).toEqual([]);
  });
});
