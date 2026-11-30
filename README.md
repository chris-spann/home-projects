# Home Projects

A Jira-style tracker for projects around the house — renovations, repairs and recurring maintenance —
for a small household.

## Features

- **Projects → tasks → subtasks.** Big efforts ("Kitchen remodel") hold tasks, which hold subtasks.
- **Dependencies.** "A blocks B" links. An item is automatically **Blocked** while any blocker is
  still open — blocked is derived, never a status you have to remember to clear. Circular
  dependencies are rejected. A separate **On hold** flag (with a reason) covers outside waits like
  permits or contractor availability.
- **Statuses:** Backlog → To Do → In Progress → Done (plus Won't Do).
- **Views:** a filterable issue list with a "Ready to work" view, a project hierarchy with progress
  and budget rollups, and a dependency graph that highlights the critical path.
- **Budget:** estimated vs actual cost per item, rolled up to the project, with variance.
- **Contractors** with quotes; accepting a quote assigns the contractor.
- **Rooms**, assignees, priorities, start/due dates.
- **Photos and attachments** (before/after, receipts, documents). iPhone HEIC photos are converted
  in the browser.
- **Recurring maintenance:** marking a recurring item done creates the next one.
- **History:** every change is recorded with who made it.

## Getting started (local)

```bash
npm install
cp .env.local.example .env.local
npm run db:seed     # optional: sample data + a dev login (dev@local / dev)
npm run dev
```

Open [http://localhost:3000](http://localhost:3000).

Locally the database is [PGlite](https://pglite.dev) (Postgres running in-process) stored in
`./data/pglite`, and uploads go to `./data/uploads`. No Docker or AWS needed.

## Your data lives in `./data` (locally)

`./data` is git-ignored, so it is **not** recoverable from git. Don't `rm -rf data` to "clean up" —
that deletes your real projects and photos. In AWS, data lives in Aurora DSQL and S3 (see
[docs/DEPLOY.md](docs/DEPLOY.md) for backups).

## Deploying to AWS

See [docs/DEPLOY.md](docs/DEPLOY.md). In short: SST deploys Next.js to Lambda + CloudFront, with
Aurora DSQL for the database and a private S3 bucket for attachments — roughly $1–5/month at
household scale.

## Stack

Next.js 16 (App Router) + React 19 + TypeScript + Tailwind CSS 4 + Drizzle ORM (PGlite locally,
Aurora DSQL in AWS) + React Flow/dagre for the graph + SST for infrastructure.

The schema avoids foreign keys, sequences and JSON columns because Aurora DSQL doesn't support
them; referential integrity is enforced in `src/lib/repo`.

## Checks

```bash
npm run lint          # ESLint
npm run typecheck     # tsc
npm run format        # Prettier writes; `npm run format:check` only reports
npm test              # Vitest
```

A Husky pre-commit hook runs lint-staged (ESLint + Prettier on staged files) and the test suite.

## Changing the schema

Edit `src/lib/db/schema.ts`, then `npm run db:generate` to create a migration in `drizzle/`.
Local PGlite applies migrations automatically on startup; for AWS run `npm run db:migrate`
(see the deploy guide).
