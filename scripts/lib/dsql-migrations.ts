// Pure helpers for applying drizzle-kit migrations to Aurora DSQL (unit-tested).
//
// DSQL rules this handles (https://docs.aws.amazon.com/aurora-dsql/latest/userguide/):
//  - A transaction may contain only ONE DDL statement, and DDL can't be mixed with DML.
//    -> every statement runs on its own in autocommit mode.
//  - Indexes must be built with `CREATE [UNIQUE] INDEX ASYNC`, whose grammar has no
//    `USING <method>` clause and no CONCURRENTLY. -> rewritten; the returned job is awaited.
//  - Re-runs must be safe. -> CREATE TABLE / CREATE INDEX get IF NOT EXISTS, and progress is
//    recorded per statement in `_migrations`.
import { createHash } from "node:crypto";

export const BREAKPOINT = "--> statement-breakpoint";

/**
 * Split SQL into statements. Splits on drizzle's breakpoint marker and on top-level
 * semicolons, ignoring semicolons inside quotes, dollar-quoted bodies and comments.
 */
export function splitStatements(sql: string): string[] {
  const out: string[] = [];
  for (const chunk of sql.split(BREAKPOINT)) {
    for (const stmt of splitOnSemicolons(chunk)) {
      const cleaned = stripComments(stmt).trim();
      if (cleaned) out.push(stmt.trim());
    }
  }
  return out;
}

function splitOnSemicolons(sql: string): string[] {
  const parts: string[] = [];
  let current = "";
  let i = 0;
  while (i < sql.length) {
    const ch = sql[i];
    const next = sql[i + 1];
    if (ch === "-" && next === "-") {
      const end = sql.indexOf("\n", i);
      const stop = end === -1 ? sql.length : end;
      current += sql.slice(i, stop);
      i = stop;
      continue;
    }
    if (ch === "/" && next === "*") {
      const end = sql.indexOf("*/", i + 2);
      const stop = end === -1 ? sql.length : end + 2;
      current += sql.slice(i, stop);
      i = stop;
      continue;
    }
    if (ch === "'" || ch === '"') {
      let j = i + 1;
      while (j < sql.length) {
        if (sql[j] === ch) {
          if (sql[j + 1] === ch)
            j += 2; // escaped '' or ""
          else break;
        } else j++;
      }
      current += sql.slice(i, j + 1);
      i = j + 1;
      continue;
    }
    if (ch === "$") {
      const tag = /^\$[A-Za-z_]*\$/.exec(sql.slice(i))?.[0];
      if (tag) {
        const end = sql.indexOf(tag, i + tag.length);
        const stop = end === -1 ? sql.length : end + tag.length;
        current += sql.slice(i, stop);
        i = stop;
        continue;
      }
    }
    if (ch === ";") {
      parts.push(current);
      current = "";
      i++;
      continue;
    }
    current += ch;
    i++;
  }
  parts.push(current);
  return parts;
}

function stripComments(sql: string): string {
  return sql.replace(/--[^\n]*/g, "").replace(/\/\*[\s\S]*?\*\//g, "");
}

export type StatementKind = "create_index" | "ddl" | "dml";

const DDL_RE = /^\s*(CREATE|ALTER|DROP|COMMENT|GRANT|REVOKE|TRUNCATE)\b/i;

export function classifyStatement(stmt: string): StatementKind {
  const s = stripComments(stmt);
  if (/^\s*CREATE\s+(UNIQUE\s+)?INDEX\b/i.test(s)) return "create_index";
  if (DDL_RE.test(s)) return "ddl";
  return "dml";
}

/** Rewrite one drizzle-generated statement into something DSQL accepts (idempotently). */
export function rewriteForDsql(stmt: string): string {
  let s = stripComments(stmt).trim().replace(/;\s*$/, "");

  const index =
    /^CREATE\s+(UNIQUE\s+)?INDEX\s+(?:CONCURRENTLY\s+)?(?:ASYNC\s+)?(IF\s+NOT\s+EXISTS\s+)?/i.exec(
      s,
    );
  if (index) {
    const unique = index[1] ? "UNIQUE " : "";
    s = `CREATE ${unique}INDEX ASYNC IF NOT EXISTS ${s.slice(index[0].length)}`;
    // DSQL's grammar has no access-method clause (it only has its own btree).
    s = s.replace(/\s+USING\s+btree\s*(?=\()/i, " ");
    return s;
  }

  const table = /^CREATE\s+TABLE\s+(?!IF\s+NOT\s+EXISTS\b)/i.exec(s);
  if (table) return `CREATE TABLE IF NOT EXISTS ${s.slice(table[0].length)}`;

  return s;
}

export interface PlannedStatement {
  index: number;
  kind: StatementKind;
  sql: string;
}

export function planMigration(sql: string): PlannedStatement[] {
  return splitStatements(sql).map((raw, index) => ({
    index,
    kind: classifyStatement(raw),
    sql: rewriteForDsql(raw),
  }));
}

export function checksum(sql: string): string {
  return createHash("sha256").update(sql).digest("hex");
}

/** Migration file order from drizzle's journal (falls back to sorted filenames). */
export function orderMigrations(
  files: string[],
  journal?: { entries?: { idx: number; tag: string }[] },
): string[] {
  const sqlFiles = files.filter((f) => f.endsWith(".sql"));
  const entries = journal?.entries;
  if (!entries?.length) return [...sqlFiles].sort();
  const ordered = [...entries].sort((a, b) => a.idx - b.idx).map((e) => `${e.tag}.sql`);
  const missing = ordered.filter((f) => !sqlFiles.includes(f));
  if (missing.length)
    throw new Error(`Journal lists missing migration files: ${missing.join(", ")}`);
  const extra = sqlFiles.filter((f) => !ordered.includes(f)).sort();
  return [...ordered, ...extra];
}

export const MIGRATIONS_TABLE_DDL = `CREATE TABLE IF NOT EXISTS _migrations (
  name text PRIMARY KEY,
  hash text NOT NULL,
  applied_statements integer NOT NULL DEFAULT 0,
  started_at timestamp with time zone NOT NULL DEFAULT now(),
  completed_at timestamp with time zone
)`;
