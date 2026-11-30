# Running and deploying Home Projects

Home Projects runs in two places:

- **Locally**, with an in-process Postgres (PGlite) stored in `./data/pglite` and uploads saved in `./data/uploads`. No AWS account is needed.
- **On AWS**, deployed with [SST](https://sst.dev) v4. The setup is:
  - Next.js on Lambda, behind CloudFront.
  - **Aurora DSQL**, a serverless database that speaks Postgres.
  - A **private S3 bucket** for photos and documents.
  - Logins are the household's own email + password accounts. No Cognito.

```
browser ──► CloudFront ──► Lambda (Next.js) ──IAM token──► Aurora DSQL
   │                          │
   └──presigned PUT/GET──► S3 bucket (private)
```

---

## 1. Run it locally

```bash
npm install
cp .env.local.example .env.local   # optional: set SESSION_SECRET to any long random string
npm run db:seed                    # demo data + the dev login
npm run dev                        # http://localhost:3000
```

Sign in as **dev@local** with the password **dev**.

To add more local logins, run the command below. **Stop `npm run dev` first**, because only one process can open PGlite at a time.

```bash
npm run user:create -- --email chris@example.com --name Chris
npm run user:create -- --email chris@example.com --reset   # change a password (signs them out everywhere)
```

The script asks for the password without showing it on screen. You can also pipe one in, e.g. `echo 'pw' | npm run user:create -- …`.

Uploaded files go to `./data/uploads`. Locally they use a signed upload URL served by `PUT /api/attachments/upload`, so nothing talks to S3.

`npm test`, `npm run typecheck` and `npm run lint` all run without any AWS setup.

---

## 2. One-time AWS setup

### 2.1 Credentials

Use IAM Identity Center (SSO) rather than long-lived access keys.

1. Open the AWS console and go to **IAM Identity Center**. Enable it, create a user for yourself, and assign that user to the account with the **AdministratorAccess** permission set.
   - SST creates many kinds of resources: IAM roles, Lambda, CloudFront, S3, DSQL, AWS Backup, SSM parameters, and its own state bucket.
   - Admin access on a personal account is the simple, supported setup.
   - A tighter policy is possible, but you'd have to maintain it every time SST's needs change.
2. On your machine, install the AWS CLI v2 and run:

   ```bash
   aws configure sso
   # SSO start URL: from the Identity Center dashboard
   # region: us-east-1
   # profile name: home-projects
   ```

3. Check that it works:

   ```bash
   export AWS_PROFILE=home-projects
   aws sso login            # when the session expires (every 8–12 h)
   aws sts get-caller-identity
   ```

Keep `AWS_PROFILE=home-projects` exported in the shell you deploy from. SST uses the standard AWS credential chain.

If you have to use an IAM user with access keys, run `aws configure --profile home-projects` instead. Don't commit the keys.

### 2.2 Region

The app deploys to **us-east-1** by default. To use another region, set `HP_AWS_REGION=us-east-2` (or similar) before every `sst` command. Pick a region where Aurora DSQL is available, and don't change it after the first deploy.

### 2.3 Session secret

This is a random string used to HMAC session tokens. Rotating it signs everyone out.

```bash
npx sst secret set SessionSecret "$(openssl rand -base64 48)" --stage production
```

### 2.4 Custom domain (optional)

Without a custom domain, the app is served at the `https://xxxx.cloudfront.net` URL printed by the deploy.

- **Domain hosted in Route 53 in this account:** run `export HP_DOMAIN=projects.example.com` before deploying. SST creates the certificate and DNS records.
- **DNS hosted somewhere else:**
  1. Create an ACM certificate for the name **in us-east-1** and validate it.
  2. Export both values:

     ```bash
     export HP_DOMAIN=projects.example.com
     export HP_DOMAIN_CERT_ARN=arn:aws:acm:us-east-1:…
     ```

  3. After deploying, add a CNAME from the domain to the CloudFront hostname.

Set the same variables on **every** deploy. If you leave them out, SST removes the domain.

---

## 3. Deploy

```bash
npx sst deploy --stage production      # or: npm run deploy
```

The first deploy takes 10–15 minutes (CloudFront is slow to create). It prints:

```
url:          https://dxxxxxxxx.cloudfront.net
bucket:       home-projects-production-uploadsbucket-…
dsqlEndpoint: xxxxxxxxxxxxxxxxxxxxxxxxxx.dsql.us-east-1.on.aws
```

The production stage is protected:

- `protect: true` stops `sst remove` from running.
- `removal: retain` keeps the database and bucket even if the stage is removed.
- DSQL deletion protection is turned on.

### 3.1 Create the database tables

PGlite migrates itself locally, but DSQL needs an explicit step. Run it after the first deploy and after any deploy that adds a migration:

```bash
npx sst shell --stage production -- npm run db:migrate
```

`sst shell` provides the cluster endpoint and credentials to the script. The script:

- Applies `drizzle/*.sql` in order, one statement per transaction, because DSQL allows only one DDL statement per transaction.
- Rewrites `CREATE INDEX` to `CREATE INDEX ASYNC` and waits for each index build.
- Records progress per statement in a `_migrations` table, so you can safely re-run it.

To see the SQL it would run without connecting, use `npm run db:migrate -- --dry-run`.

### 3.2 Create the household logins

```bash
npx sst shell --stage production -- npm run user:create -- --email chris@example.com --name Chris
npx sst shell --stage production -- npm run user:create -- --email sam@example.com --name Sam
```

The demo user `dev@local` doesn't exist in production. Only the logins you create here can sign in.

### 3.3 Smoke test

1. Open the URL and sign in.
2. Open an issue and upload a photo, including one from an iPhone (HEIC). HEIC photos are converted to JPEG in the browser.
3. Check that the photo's thumbnail appears.

### 3.4 Later updates

```bash
git pull
npm run db:generate                                      # only if you changed src/lib/db/schema.ts
npx sst shell --stage production -- npm run db:migrate   # only if drizzle/ has a new migration
npx sst deploy --stage production
```

Keep schema changes additive: add tables, columns and indexes. Then run the migration before deploying code that uses the new schema.

Some Postgres features don't exist in DSQL, notably `TRUNCATE`, triggers, PL/pgSQL, temp tables and extensions. Check before writing migrations by hand.

### 3.5 A throwaway test stage (optional)

```bash
npx sst secret set SessionSecret "$(openssl rand -base64 48)" --stage dev
npx sst deploy --stage dev     # its own cluster + bucket; removed completely by:
npx sst remove --stage dev
```

`npx sst dev` runs Next locally against a dev stage's real cluster and bucket. Its CORS rule allows `http://localhost:3000`.

---

## 4. What it costs

Estimates for one household (2–4 people, a few GB of photos), at us-east-1 prices in late 2026:

| Service               | What                               | Typical monthly                                                                                                 |
| --------------------- | ---------------------------------- | --------------------------------------------------------------------------------------------------------------- |
| Lambda                | Next.js server, arm64, 1 GB        | **$0**. The always-free tier is 1M requests and 400k GB-s.                                                      |
| CloudFront            | CDN in front of the app            | **$0**. The always-free tier is 1 TB and 10M requests.                                                          |
| Aurora DSQL           | database                           | **$0** if usage stays in the free tier: 100k DPUs and 1 GB per month. Beyond that, $8 per 1M DPUs and $0.33/GB. |
| S3                    | photos + static assets + SST state | $0.05–0.30. Standard storage is $0.023/GB.                                                                      |
| AWS Backup            | daily DSQL backups, 35 days        | cents                                                                                                           |
| SSM / CloudWatch Logs | secret storage, logs               | cents                                                                                                           |
| Route 53 (optional)   | hosted zone for a custom domain    | $0.50, plus about $15/year for the domain itself                                                                |

**Expected total: about $0–2/month**, plus $0.50 with a Route 53 domain. The main risk is DSQL usage above its free tier.

- If you're worried, set an AWS Budget alert at $5. In the console: **Billing → Budgets → Create**.
- New AWS accounts (since July 2025) also get $200 of credits.

---

## 5. Backups and recovery

- **Database:** the production stage creates an AWS Backup plan for the DSQL cluster: daily at 05:00 UTC, kept 35 days, stored in a dedicated vault.
  - To restore, go to **AWS Backup → Protected resources → the cluster → Restore**. The restore creates a **new** cluster.
  - To use the restored cluster, point the app at it: in `infra/database.ts`, replace `new sst.aws.Dsql(...)` with `sst.aws.Dsql.get("Database", { id: "<new cluster id>" })`, then redeploy.
  - Practice a restore once so you know it works.
- **Photos:** the bucket has versioning turned on. Deleted or overwritten files stay recoverable for 30 days: in the S3 console, choose "Show versions" and restore the version you want.
- **Belt and braces:** for an off-AWS copy of the files, run this occasionally:

  ```bash
  aws s3 sync s3://<bucket> ./backup
  ```

---

## 6. Teardown

Production is deliberately hard to delete. To remove everything:

1. In `sst.config.ts`, temporarily change `protect: production` to `protect: false`.
2. Run `npx sst remove --stage production`. This deletes the Lambda functions, CloudFront distribution and IAM roles. Because of `removal: retain`, the DSQL cluster and the uploads bucket are kept.
3. Delete the kept resources by hand:

   ```bash
   aws dsql update-cluster --identifier <cluster-id> --no-deletion-protection-enabled
   aws dsql delete-cluster --identifier <cluster-id>
   aws s3 rm s3://<bucket> --recursive          # then delete all versions in the console ("Empty bucket")
   aws s3api delete-bucket --bucket <bucket>
   ```

4. In AWS Backup, delete the recovery points and then the vault.
5. Optionally delete SST's own bootstrap resources: the `sst-state-…` and `sst-asset-…` buckets, and the `/sst/` SSM parameters.

---

## 7. Configuration reference

| Variable                                           | Where                                                   | Meaning                                                                                              |
| -------------------------------------------------- | ------------------------------------------------------- | ---------------------------------------------------------------------------------------------------- |
| `DB_DRIVER`                                        | Lambda (set by SST)                                     | `dsql` uses Aurora DSQL. Leave it unset locally to use PGlite.                                       |
| `DSQL_ENDPOINT`, `DSQL_REGION`                     | Lambda (set by SST)                                     | The cluster to connect to. Under `sst shell` these come from the linked `Database` resource instead. |
| `DSQL_USER`                                        | optional                                                | Postgres role. The default is `admin`, which uses `dsql:DbConnectAdmin`.                             |
| `S3_BUCKET`                                        | Lambda (set by SST)                                     | The uploads bucket. If no bucket is configured, files are stored on local disk.                      |
| `SESSION_SECRET`                                   | Lambda (from the `SessionSecret` secret) / `.env.local` | HMAC key for session tokens.                                                                         |
| `COOKIE_SECURE`                                    | optional                                                | `false` to allow `next start` over plain http. Cookies are Secure in production by default.          |
| `PGLITE_DIR`, `UPLOADS_DIR`                        | local                                                   | Override the `./data/...` locations.                                                                 |
| `HP_AWS_REGION`, `HP_DOMAIN`, `HP_DOMAIN_CERT_ARN` | your shell at deploy time                               | Region and optional custom domain.                                                                   |

## 8. Troubleshooting

- **Upload fails with 403:** the presigned URL fixes the exact `Content-Type` and size, and expires after 5 minutes. Check that the page origin matches the bucket CORS rule (the site URL). If you changed `HP_DOMAIN`, redeploy so CORS picks up the new domain.
- **"Too many failed attempts":** sign-in is limited to 5 failures per email (and 20 per IP) every 15 minutes, per Lambda instance. Wait, or redeploy to reset.
- **Login works locally but not with `next start`:** production cookies are `Secure` with the `__Host-` prefix, so they need HTTPS. Set `COOKIE_SECURE=false` for local http testing.
- **The migrate script says "No DSQL cluster configured":** you ran it without `npx sst shell --stage production -- …`.
- **The infra typecheck needs SST's generated types:** `npm run typecheck:infra` runs `sst install` first. The main `npm run typecheck` skips `sst.config.ts` and `infra/`.
