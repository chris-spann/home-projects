// Seeds a local PGlite database with realistic sample data: `npm run db:seed`.
//
//   npm run db:seed              # seed ./data/pglite (or $PGLITE_DIR) if it's empty
//   npm run db:seed -- --reset   # wipe all rows first, then seed
//
// Refuses to run against Aurora DSQL (DB_DRIVER=dsql) unless --force is passed.
// Imports repo submodules directly (not "@/lib/repo", which is "server-only") and injects its
// own connection, so it runs under plain Node via tsx.
import path from "node:path";
import bcrypt from "bcryptjs";
import { count, sql } from "drizzle-orm";
import type { Db } from "@/lib/db/client";
import * as schema from "@/lib/db/schema";
import { addDays, localDateString } from "@/lib/domain";
import { addQuote, createRoom, createVendor } from "@/lib/repo/catalog";
import { setDbForTests } from "@/lib/repo/db";
import { createIssue, updateIssue } from "@/lib/repo/issues";
import { addLink } from "@/lib/repo/links";
import { createUser } from "@/lib/repo/users";
import type { Issue, IssueInput } from "@/lib/types";

const args = new Set(process.argv.slice(2));
const FORCE = args.has("--force");
const RESET = args.has("--reset");

const TABLES = [
  "activity",
  "attachments",
  "quotes",
  "issue_links",
  "issues",
  "vendors",
  "rooms",
  "sessions",
  "users",
];

async function openDb(): Promise<{ db: Db; label: string }> {
  if (process.env.DB_DRIVER === "dsql") {
    const { createDsqlDb } = await import("@/lib/db/dsql");
    return { db: await createDsqlDb(), label: "Aurora DSQL" };
  }
  const { PGlite } = await import("@electric-sql/pglite");
  const { drizzle } = await import("drizzle-orm/pglite");
  const { migrate } = await import("drizzle-orm/pglite/migrator");
  const dir = process.env.PGLITE_DIR ?? path.join(process.cwd(), "data", "pglite");
  const db = drizzle(new PGlite(dir), { schema });
  await migrate(db, { migrationsFolder: path.join(process.cwd(), "drizzle") });
  return { db: db as unknown as Db, label: dir };
}

const today = localDateString();
const inDays = (n: number) => addDays(today, n);
const dollars = (d: number) => Math.round(d * 100);

async function seed(actorId: string, otherUserId: string) {
  // ---- Rooms ----
  const room = Object.fromEntries(
    await Promise.all(
      (
        [
          ["Kitchen", "#f59e0b"],
          ["Primary Bath", "#06b6d4"],
          ["Garage", "#64748b"],
          ["Yard", "#22c55e"],
          ["Basement", "#8b5cf6"],
          ["Whole House", "#2563eb"],
        ] as const
      ).map(async ([name, color]) => [name, (await createRoom({ name, color })).id]),
    ),
  ) as Record<string, string>;

  // ---- Vendors ----
  const vendor = {
    electric: await createVendor({
      name: "Bright Spark Electric",
      trade: "Electrician",
      phone: "555-0142",
      email: "office@brightspark.example",
      website: "https://brightspark.example",
      notes: "Licensed master electrician. Pulls permits himself.",
    }),
    plumbing: await createVendor({
      name: "Flow Right Plumbing",
      trade: "Plumber",
      phone: "555-0187",
      email: "jobs@flowright.example",
      website: null,
      notes: "Ask for Maria. Cash discount 5%.",
    }),
    drywall: await createVendor({
      name: "Level Line Drywall",
      trade: "Drywall & Paint",
      phone: "555-0113",
      email: null,
      website: null,
      notes: "Booked ~3 weeks out.",
    }),
    landscaping: await createVendor({
      name: "Greenway Landscaping",
      trade: "Landscaper",
      phone: "555-0166",
      email: "hello@greenway.example",
      website: "https://greenway.example",
      notes: null,
    }),
  };

  const make = (input: IssueInput) => createIssue(input, actorId);
  const block = async (...chain: Issue[]) => {
    for (let i = 0; i < chain.length - 1; i++) {
      await addLink(chain[i].id, chain[i + 1].id, "blocks", actorId);
    }
  };

  // ---- Epic: Kitchen remodel ----
  const kitchen = await make({
    type: "epic",
    title: "Kitchen remodel",
    description: "New cabinets, quartz counters, move the sink under the window.",
    status: "in_progress",
    priority: "high",
    roomId: room.Kitchen,
    startDate: inDays(-21),
    dueDate: inDays(60),
  });
  const kTask = (input: Omit<IssueInput, "type" | "parentId" | "roomId">) =>
    make({ type: "task", parentId: kitchen.id, roomId: room.Kitchen, ...input });

  const demo = await kTask({
    title: "Demo old cabinets and counters",
    status: "done",
    priority: "high",
    estCostCents: dollars(800),
    actualCostCents: dollars(650),
    estDurationDays: 3,
    assigneeId: actorId,
  });
  const electrical = await kTask({
    title: "Electrical rough-in",
    description: "Two new 20A counter circuits, under-cabinet lighting, move the range outlet.",
    status: "in_progress",
    priority: "high",
    vendorId: vendor.electric.id,
    estCostCents: dollars(3500),
    estDurationDays: 4,
    startDate: inDays(-3),
    dueDate: inDays(4),
  });
  await make({
    type: "subtask",
    parentId: electrical.id,
    title: "Add 20A circuits for counters",
    status: "done",
    roomId: room.Kitchen,
    actualCostCents: dollars(1200),
  });
  await make({
    type: "subtask",
    parentId: electrical.id,
    title: "Wire under-cabinet lighting",
    status: "todo",
    roomId: room.Kitchen,
  });
  const plumbing = await kTask({
    title: "Plumbing rough-in for sink move",
    status: "todo",
    priority: "high",
    vendorId: vendor.plumbing.id,
    estCostCents: dollars(2200),
    estDurationDays: 2,
    onHold: true,
    onHoldReason: "Waiting on plumbing permit from the city",
  });
  const drywall = await kTask({
    title: "Patch and finish drywall",
    status: "todo",
    vendorId: vendor.drywall.id,
    estCostCents: dollars(1200),
    estDurationDays: 3,
  });
  const paint = await kTask({
    title: "Paint walls and ceiling",
    status: "backlog",
    estCostCents: dollars(400),
    estDurationDays: 2,
    assigneeId: otherUserId,
    description: "Benjamin Moore 'Simply White', eggshell walls, flat ceiling.",
  });
  const cabinets = await kTask({
    title: "Install cabinets",
    status: "backlog",
    estCostCents: dollars(9000),
    estDurationDays: 5,
  });
  const counters = await kTask({
    title: "Template and install countertops",
    status: "backlog",
    estCostCents: dollars(4500),
    estDurationDays: 7,
  });
  await block(demo, electrical, drywall, paint, cabinets, counters);
  await addLink(demo.id, plumbing.id, "blocks", actorId);
  await addLink(plumbing.id, drywall.id, "blocks", actorId);

  await addQuote(
    {
      issueId: electrical.id,
      vendorId: vendor.electric.id,
      amountCents: dollars(3500),
      status: "accepted",
      notes: "Includes permit and inspection.",
    },
    actorId,
  );
  await addQuote(
    {
      issueId: plumbing.id,
      vendorId: vendor.plumbing.id,
      amountCents: dollars(2200),
      status: "accepted",
    },
    actorId,
  );
  await addQuote(
    {
      issueId: drywall.id,
      vendorId: vendor.drywall.id,
      amountCents: dollars(1350),
      status: "pending",
      notes: "Could drop to $1,200 if booked with the basement job.",
    },
    actorId,
  );

  // ---- Epic: Finish basement ----
  const basement = await make({
    type: "epic",
    title: "Finish basement",
    description: "Family room + guest bedroom. Egress window already done.",
    status: "todo",
    priority: "medium",
    roomId: room.Basement,
    dueDate: inDays(150),
  });
  const bTask = (input: Omit<IssueInput, "type" | "parentId" | "roomId">) =>
    make({ type: "task", parentId: basement.id, roomId: room.Basement, ...input });

  const framing = await bTask({
    title: "Frame walls",
    status: "todo",
    estCostCents: dollars(3000),
    estDurationDays: 5,
    assigneeId: actorId,
  });
  await make({
    type: "subtask",
    parentId: framing.id,
    title: "Buy lumber and fasteners",
    status: "todo",
    roomId: room.Basement,
    estCostCents: dollars(900),
  });
  await make({
    type: "subtask",
    parentId: framing.id,
    title: "Mark wall layout on slab",
    status: "done",
    roomId: room.Basement,
  });
  const bElectrical = await bTask({
    title: "Basement electrical",
    status: "backlog",
    vendorId: vendor.electric.id,
    estCostCents: dollars(2800),
    estDurationDays: 3,
  });
  const insulation = await bTask({
    title: "Insulate exterior walls",
    status: "backlog",
    estCostCents: dollars(1500),
    estDurationDays: 2,
  });
  const bDrywall = await bTask({
    title: "Basement drywall",
    status: "backlog",
    vendorId: vendor.drywall.id,
    estCostCents: dollars(4000),
    estDurationDays: 6,
  });
  const flooring = await bTask({
    title: "Install LVP flooring",
    status: "backlog",
    estCostCents: dollars(3500),
    estDurationDays: 3,
  });
  await block(framing, bElectrical, insulation, bDrywall, flooring);
  await addLink(electrical.id, bElectrical.id, "relates", actorId);
  await addQuote(
    {
      issueId: bDrywall.id,
      vendorId: vendor.drywall.id,
      amountCents: dollars(3800),
      status: "pending",
    },
    actorId,
  );
  await addQuote(
    {
      issueId: bElectrical.id,
      vendorId: vendor.electric.id,
      amountCents: dollars(2600),
      status: "pending",
    },
    actorId,
  );

  // ---- Standalone tasks ----
  await make({
    type: "task",
    title: "Fix leaky primary bath faucet",
    status: "todo",
    priority: "urgent",
    roomId: room["Primary Bath"],
    vendorId: vendor.plumbing.id,
    estCostCents: dollars(250),
    dueDate: inDays(5),
  });
  await make({
    type: "task",
    title: "Re-caulk the tub",
    status: "done",
    roomId: room["Primary Bath"],
    estCostCents: dollars(20),
    actualCostCents: dollars(15),
    assigneeId: otherUserId,
  });
  await make({
    type: "task",
    title: "Garage wall shelving",
    status: "backlog",
    priority: "low",
    roomId: room.Garage,
    estCostCents: dollars(300),
    estDurationDays: 1,
  });
  await make({
    type: "task",
    title: "Spring lawn aeration and overseed",
    status: "todo",
    roomId: room.Yard,
    vendorId: vendor.landscaping.id,
    estCostCents: dollars(180),
    dueDate: inDays(30),
  });

  // ---- Recurring maintenance ----
  // Complete last quarter's filter change so the next instance is created by the repo itself.
  const filter = await make({
    type: "task",
    title: "Replace HVAC filter",
    description: "16x25x1, MERV 8. Spares are on the shelf by the furnace.",
    status: "todo",
    roomId: room["Whole House"],
    assigneeId: actorId,
    estCostCents: dollars(25),
    estDurationDays: 1,
    recurrenceDays: 90,
    recurrenceAnchor: "completion",
    dueDate: inDays(-2),
  });
  await updateIssue(filter.id, { status: "done", actualCostCents: dollars(23) }, actorId);
  await make({
    type: "task",
    title: "Clean gutters",
    status: "todo",
    roomId: room.Yard,
    vendorId: vendor.landscaping.id,
    estCostCents: dollars(150),
    recurrenceDays: 180,
    recurrenceAnchor: "due",
    dueDate: inDays(20),
  });
}

async function issueCount(db: Db): Promise<number> {
  const [row] = await db.select({ n: count() }).from(schema.issues);
  return Number(row?.n ?? 0);
}

async function main() {
  if (process.env.DB_DRIVER === "dsql" && !FORCE) {
    console.error(
      "[seed] DB_DRIVER=dsql: refusing to seed a deployed database. Pass --force to override.",
    );
    process.exit(1);
  }
  const { db, label } = await openDb();
  setDbForTests(db);

  if (RESET) {
    for (const table of TABLES) await db.execute(sql.raw(`DELETE FROM ${table}`));
    console.log(`[seed] wiped ${label}`);
  } else {
    const count = await issueCount(db);
    if (count > 0) {
      console.log(`[seed] ${label} already has ${count} issues; pass --reset to wipe and reseed.`);
      return;
    }
  }

  const passwordHash = await bcrypt.hash("dev", 10);
  const dev = await createUser({ email: "dev@local", name: "Dev", passwordHash });
  const sam = await createUser({ email: "sam@local", name: "Sam", passwordHash });
  await seed(dev.id, sam.id);

  console.log(
    `[seed] seeded ${await issueCount(db)} issues into ${label}. Log in as dev@local / dev.`,
  );
}

main().then(
  () => process.exit(0),
  (err) => {
    console.error("[seed] failed:", err);
    process.exit(1);
  },
);
