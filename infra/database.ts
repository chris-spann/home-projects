// Aurora DSQL: serverless Postgres-compatible database, no VPC needed (IAM auth over TLS).
//
// COST: pay per use — $8 per million DPUs + $0.33/GB-month storage, with an always-free tier
// of 100k DPUs and 1 GB per month. A household tracker should stay inside the free tier
// (≈ $0). Scales to zero when idle, no per-hour charge.
// Backups (production only) go through AWS Backup: warm storage is ~$0.05–0.10/GB-month, so
// pennies for a database this size.
const isProduction = $app.stage === "production";

export const database = new sst.aws.Dsql("Database", {
  backup: isProduction ? { schedule: "cron(0 5 ? * * *)", retention: "35 days" } : false,
  transform: {
    cluster: (args) => {
      // Production can't be deleted by accident (also `removal: retain` in sst.config.ts).
      args.deletionProtectionEnabled = isProduction;
      args.tags = { ...(args.tags as Record<string, string> | undefined), app: "home-projects" };
    },
  },
});
