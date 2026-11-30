import type { Db } from "./client";

// Placeholder — the infra work implements this (node-postgres Pool + @aws-sdk/dsql-signer IAM tokens).
export async function createDsqlDb(): Promise<Db> {
  throw new Error("DSQL driver not implemented yet");
}
