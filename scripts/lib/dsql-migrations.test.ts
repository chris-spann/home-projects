import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import {
  classifyStatement,
  orderMigrations,
  planMigration,
  rewriteForDsql,
  splitStatements,
} from "./dsql-migrations";

describe("splitStatements", () => {
  it("splits on drizzle breakpoints and trailing semicolons", () => {
    const sql = `CREATE TABLE "a" (id int);\n--> statement-breakpoint\nCREATE INDEX "i" ON "a" USING btree ("id");--> statement-breakpoint\n`;
    expect(splitStatements(sql)).toEqual([
      'CREATE TABLE "a" (id int)',
      'CREATE INDEX "i" ON "a" USING btree ("id")',
    ]);
  });

  it("splits plain multi-statement SQL but not inside quotes, comments or $$ bodies", () => {
    const sql = [
      "INSERT INTO t VALUES ('a;b', \"we;ird\");",
      "-- a comment; with a semicolon",
      "/* block; comment */ UPDATE t SET x = 1;",
      "CREATE FUNCTION f() RETURNS int AS $$ SELECT 1; $$ LANGUAGE sql;",
      "SELECT 'it''s; fine';",
    ].join("\n");
    const parts = splitStatements(sql);
    expect(parts).toHaveLength(4);
    expect(parts[0]).toBe("INSERT INTO t VALUES ('a;b', \"we;ird\")");
    expect(parts[1]).toContain("UPDATE t SET x = 1");
    expect(parts[2]).toContain("$$ SELECT 1; $$");
    expect(parts[3]).toBe("SELECT 'it''s; fine'");
  });

  it("drops empty and comment-only chunks", () => {
    expect(splitStatements(";\n -- nothing\n;--> statement-breakpoint\n  ")).toEqual([]);
  });
});

describe("rewriteForDsql", () => {
  it.each([
    [
      'CREATE INDEX "activity_issue_idx" ON "activity" USING btree ("issue_id","at")',
      'CREATE INDEX ASYNC IF NOT EXISTS "activity_issue_idx" ON "activity" ("issue_id","at")',
    ],
    [
      'CREATE UNIQUE INDEX "users_email_idx" ON "users" USING btree ("email");',
      'CREATE UNIQUE INDEX ASYNC IF NOT EXISTS "users_email_idx" ON "users" ("email")',
    ],
    [
      'create index concurrently if not exists "x" on "t" ("a")',
      'CREATE INDEX ASYNC IF NOT EXISTS "x" on "t" ("a")',
    ],
    ['CREATE INDEX ASYNC "x" ON "t" ("a")', 'CREATE INDEX ASYNC IF NOT EXISTS "x" ON "t" ("a")'],
    ['CREATE TABLE "rooms" (\n\t"id" uuid)', 'CREATE TABLE IF NOT EXISTS "rooms" (\n\t"id" uuid)'],
    [
      'CREATE TABLE IF NOT EXISTS "rooms" (id uuid)',
      'CREATE TABLE IF NOT EXISTS "rooms" (id uuid)',
    ],
    ['ALTER TABLE "issues" ADD COLUMN "x" text', 'ALTER TABLE "issues" ADD COLUMN "x" text'],
  ])("%s", (input, expected) => {
    expect(rewriteForDsql(input)).toBe(expected);
  });

  it("keeps a partial index's WHERE clause", () => {
    expect(rewriteForDsql('CREATE INDEX "p" ON "t" USING btree ("a") WHERE "a" > 1')).toBe(
      'CREATE INDEX ASYNC IF NOT EXISTS "p" ON "t" ("a") WHERE "a" > 1',
    );
  });
});

describe("classifyStatement", () => {
  it("separates index builds, other DDL and DML", () => {
    expect(classifyStatement('CREATE UNIQUE INDEX "x" ON t (a)')).toBe("create_index");
    expect(classifyStatement('CREATE TABLE "t" (a int)')).toBe("ddl");
    expect(classifyStatement('ALTER TABLE "t" ADD COLUMN b int')).toBe("ddl");
    expect(classifyStatement("-- comment\nDROP INDEX x")).toBe("ddl");
    expect(classifyStatement("INSERT INTO t VALUES (1)")).toBe("dml");
    expect(classifyStatement("UPDATE t SET a = 1")).toBe("dml");
  });
});

describe("the real initial migration", () => {
  const sql = readFileSync(path.join(process.cwd(), "drizzle", "0000_init.sql"), "utf8");
  const plan = planMigration(sql);

  it("becomes one statement per table and per index, all DSQL-safe", () => {
    expect(plan.filter((s) => s.kind === "ddl")).toHaveLength(9);
    expect(plan.filter((s) => s.kind === "create_index")).toHaveLength(10);
    expect(plan.filter((s) => s.kind === "dml")).toHaveLength(0);
    for (const s of plan) {
      expect(s.sql).not.toMatch(/USING btree/i);
      expect(s.sql).not.toMatch(/;\s*$/);
      expect(s.sql.split(";").length).toBe(1);
      if (s.kind === "create_index")
        expect(s.sql).toMatch(/^CREATE (UNIQUE )?INDEX ASYNC IF NOT EXISTS /);
      else expect(s.sql).toMatch(/^CREATE TABLE IF NOT EXISTS /);
    }
  });

  it("puts tables before the indexes that need them", () => {
    const firstIndex = plan.findIndex((s) => s.kind === "create_index");
    expect(plan.slice(firstIndex).every((s) => s.kind === "create_index")).toBe(true);
  });
});

describe("orderMigrations", () => {
  it("follows the drizzle journal, then appends unknown files", () => {
    const journal = {
      entries: [
        { idx: 1, tag: "0001_b" },
        { idx: 0, tag: "0000_a" },
      ],
    };
    expect(orderMigrations(["0001_b.sql", "0002_c.sql", "0000_a.sql", "meta"], journal)).toEqual([
      "0000_a.sql",
      "0001_b.sql",
      "0002_c.sql",
    ]);
  });

  it("falls back to filename order and complains about missing files", () => {
    expect(orderMigrations(["0001_b.sql", "0000_a.sql"])).toEqual(["0000_a.sql", "0001_b.sql"]);
    expect(() => orderMigrations([], { entries: [{ idx: 0, tag: "0000_a" }] })).toThrow(/missing/);
  });
});
