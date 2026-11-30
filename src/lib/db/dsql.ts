// Aurora DSQL connection: node-postgres Pool authenticated with short-lived IAM tokens.
//
// - Endpoint/region come from DSQL_ENDPOINT / DSQL_REGION (set on the Lambda by sst.config.ts),
//   falling back to the linked `Database` resource that `sst shell` / `sst dev` inject.
// - pg calls `password` for every NEW connection, so each connection gets a fresh token; tokens
//   only need to be valid at connect time. DSQL closes connections after 1 hour, so idle
//   connections are recycled well before that.
// - Default role is `admin` (dsql:DbConnectAdmin, granted by linking the cluster). To use a
//   least-privilege Postgres role instead, set DSQL_USER and grant dsql:DbConnect.
import type { PoolConfig } from "pg";
import type { Db } from "./client";
import * as schema from "./schema";

export interface DsqlConfig {
  endpoint: string;
  region: string;
  user: string;
}

function linkedDatabase(): { endpoint?: string; region?: string } {
  const raw = process.env.SST_RESOURCE_Database;
  if (!raw) return {};
  try {
    return JSON.parse(raw) as { endpoint?: string; region?: string };
  } catch {
    return {};
  }
}

/** Region from the hostname, e.g. "abc123.dsql.us-east-1.on.aws" -> "us-east-1". */
export function regionFromEndpoint(endpoint: string): string | undefined {
  return /\.dsql(?:-[a-z0-9]+)?\.([a-z0-9-]+)\.on\.aws$/.exec(endpoint)?.[1];
}

export function resolveDsqlConfig(env: Record<string, string | undefined> = process.env): DsqlConfig {
  const linked = env === process.env ? linkedDatabase() : {};
  const endpoint = env.DSQL_ENDPOINT || linked.endpoint;
  if (!endpoint) {
    throw new Error(
      "DB_DRIVER=dsql but no DSQL endpoint: set DSQL_ENDPOINT or run under `sst shell`.",
    );
  }
  const region =
    env.DSQL_REGION || linked.region || regionFromEndpoint(endpoint) || env.AWS_REGION;
  if (!region) throw new Error("Can't determine the DSQL region: set DSQL_REGION.");
  return { endpoint, region, user: env.DSQL_USER || "admin" };
}

export async function createDsqlPoolConfig(config = resolveDsqlConfig()): Promise<PoolConfig> {
  const { DsqlSigner } = await import("@aws-sdk/dsql-signer");
  const signer = new DsqlSigner({ hostname: config.endpoint, region: config.region });
  const admin = config.user === "admin";
  return {
    host: config.endpoint,
    port: 5432,
    user: config.user,
    database: "postgres",
    password: () => (admin ? signer.getDbConnectAdminAuthToken() : signer.getDbConnectAuthToken()),
    ssl: { rejectUnauthorized: true },
    // A Lambda instance handles one request at a time; a couple of connections covers
    // parallel queries within a request without hoarding DSQL sessions.
    max: Number(process.env.DSQL_POOL_MAX ?? 3),
    idleTimeoutMillis: 5 * 60 * 1000,
    connectionTimeoutMillis: 10_000,
    // Recycle before DSQL's 1-hour connection limit.
    maxLifetimeSeconds: 50 * 60,
  };
}

export async function createDsqlDb(): Promise<Db> {
  const { Pool } = await import("pg");
  const { drizzle } = await import("drizzle-orm/node-postgres");
  const pool = new Pool(await createDsqlPoolConfig());
  // Don't crash the process on a background error from an idle connection (e.g. DSQL closing it).
  pool.on("error", (err) => console.error("DSQL pool error", err));
  return drizzle(pool, { schema }) as unknown as Db;
}
