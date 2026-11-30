// Apply drizzle/*.sql migrations to Aurora DSQL.
//
//   npm run db:migrate                 # against the cluster in DSQL_ENDPOINT / `sst shell`
//   npm run db:migrate -- --dry-run    # print the rewritten statements, don't connect
//   npm run db:migrate -- --status     # read-only: list which migrations are applied/pending
//
// Production:  npx sst shell --stage production -- npm run db:migrate
//
// Local dev doesn't need this: PGlite runs drizzle's migrator on startup (src/lib/db/client.ts).
// Each statement runs in its own autocommit transaction (DSQL: one DDL per transaction, no
// DDL+DML mixing); indexes are created with CREATE INDEX ASYNC and awaited via sys.jobs.
// Progress is tracked per statement in `_migrations`, so a re-run resumes where it stopped.
import { readFile, readdir } from "node:fs/promises";
import path from "node:path";
import pg from "pg";
import { createDsqlPoolConfig, resolveDsqlConfig } from "../src/lib/db/dsql";
import {
  MIGRATIONS_TABLE_DDL,
  checksum,
  orderMigrations,
  planMigration,
} from "./lib/dsql-migrations";

const MIGRATIONS_DIR = path.join(process.cwd(), "drizzle");
const dryRun = process.argv.includes("--dry-run");
const statusOnly = process.argv.includes("--status");

async function loadMigrations() {
  const files = await readdir(MIGRATIONS_DIR);
  let journal: { entries?: { idx: number; tag: string }[] } | undefined;
  try {
    journal = JSON.parse(
      await readFile(path.join(MIGRATIONS_DIR, "meta", "_journal.json"), "utf8"),
    );
  } catch {
    journal = undefined;
  }
  return Promise.all(
    orderMigrations(files, journal).map(async (file) => {
      const sql = await readFile(path.join(MIGRATIONS_DIR, file), "utf8");
      return { name: file.replace(/\.sql$/, ""), hash: checksum(sql), plan: planMigration(sql) };
    }),
  );
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

async function waitForJob(client: pg.Client, jobId: string, label: string) {
  const deadline = Date.now() + 15 * 60 * 1000;
  for (;;) {
    const { rows } = await client.query<{ status: string; details: string | null }>(
      "SELECT status, details FROM sys.jobs WHERE job_id = $1",
      [jobId],
    );
    const job = rows[0];
    // Finished jobs are purged from sys.jobs after ~30 minutes; a missing row means done.
    if (!job || job.status === "completed") return;
    if (job.status === "failed") {
      throw new Error(`Index job ${jobId} failed (${label}): ${job.details ?? "no details"}`);
    }
    if (Date.now() > deadline) throw new Error(`Timed out waiting for index job ${jobId}`);
    await sleep(2000);
  }
}

async function main() {
  const migrations = await loadMigrations();

  if (dryRun) {
    for (const m of migrations) {
      console.log(`-- ${m.name} (${m.plan.length} statements)`);
      for (const s of m.plan) console.log(`${s.sql};`);
    }
    return;
  }

  let config;
  try {
    config = resolveDsqlConfig();
  } catch (err) {
    if (process.env.DB_DRIVER !== "dsql") {
      console.log(
        "No DSQL cluster configured. Local PGlite migrates itself on startup; this script is for DSQL.\n" +
          "Run it against AWS with: npx sst shell --stage production -- npm run db:migrate",
      );
      return;
    }
    throw err;
  }

  console.log(`Migrating ${config.endpoint} as ${config.user}`);
  const client = new pg.Client(await createDsqlPoolConfig(config));
  await client.connect();
  try {
    if (statusOnly) {
      const { rows } = await client.query<{ name: string; completed_at: Date | null }>(
        "SELECT name, completed_at FROM _migrations",
      );
      const done = new Map(rows.map((r) => [r.name, r.completed_at]));
      for (const m of migrations) {
        console.log(`${done.get(m.name) ? "applied" : "PENDING"}  ${m.name}`);
      }
      return;
    }
    await client.query(MIGRATIONS_TABLE_DDL);
    const { rows } = await client.query<{
      name: string;
      hash: string;
      applied_statements: number;
      completed_at: Date | null;
    }>("SELECT name, hash, applied_statements, completed_at FROM _migrations");
    const state = new Map(rows.map((r) => [r.name, r]));

    for (const m of migrations) {
      const prev = state.get(m.name);
      if (prev?.completed_at) {
        if (prev.hash !== m.hash) {
          console.warn(`! ${m.name} changed since it was applied (hash mismatch) — not re-running`);
        } else {
          console.log(`= ${m.name} already applied`);
        }
        continue;
      }
      if (!prev) {
        await client.query("INSERT INTO _migrations (name, hash) VALUES ($1, $2)", [
          m.name,
          m.hash,
        ]);
      }
      const start = prev?.applied_statements ?? 0;
      console.log(`> ${m.name}: statements ${start + 1}..${m.plan.length}`);

      for (const stmt of m.plan.slice(start)) {
        const res = await client.query(stmt.sql);
        if (stmt.kind === "create_index") {
          const jobId = (res.rows?.[0] as { job_id?: string } | undefined)?.job_id;
          if (jobId) await waitForJob(client, jobId, stmt.sql.slice(0, 80));
        }
        await client.query("UPDATE _migrations SET applied_statements = $2 WHERE name = $1", [
          m.name,
          stmt.index + 1,
        ]);
        console.log(`  ✓ ${stmt.sql.split("\n")[0].slice(0, 100)}`);
      }
      await client.query("UPDATE _migrations SET completed_at = now() WHERE name = $1", [m.name]);
      console.log(`✓ ${m.name}`);
    }
    console.log("Migrations up to date.");
  } finally {
    await client.end();
  }
}

main().catch((err) => {
  console.error(err instanceof Error ? err.message : err);
  process.exit(1);
});
