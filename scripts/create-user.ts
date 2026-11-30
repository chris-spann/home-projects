// Create (or reset the password of) a household login.
//
//   npm run user:create -- --email chris@example.com --name Chris
//   npm run user:create -- --email chris@example.com --reset     # change password
//
// Prompts for the password without echoing it (or reads one line from stdin when piped).
// Targets local PGlite by default (stop `npm run dev` first — PGlite is single-process), or
// DSQL when DB_DRIVER=dsql / under `sst shell`:
//   npx sst shell --stage production -- npm run user:create -- --email … --name …
import { parseArgs } from "node:util";
import { hashPassword, passwordProblem } from "../src/lib/auth/password";
import {
  findUserByEmail,
  insertUser,
  isPlausibleEmail,
  normalizeEmail,
  updateUserPassword,
} from "../src/lib/auth/users";
import type { Db } from "../src/lib/db/client";

function usage(msg?: string): never {
  if (msg) console.error(`Error: ${msg}\n`);
  console.error(
    "Usage: npm run user:create -- --email <email> --name <name>\n" +
      "       npm run user:create -- --email <email> --reset",
  );
  process.exit(1);
}

/** Read a line from the terminal without echoing it. */
function promptHidden(question: string): Promise<string> {
  const stdin = process.stdin;
  if (!stdin.isTTY) {
    // Piped input: read the first line.
    return new Promise((resolve, reject) => {
      let buf = "";
      stdin.setEncoding("utf8");
      stdin.on("data", (d) => {
        buf += d;
        const nl = buf.indexOf("\n");
        if (nl !== -1) {
          stdin.pause();
          resolve(buf.slice(0, nl).replace(/\r$/, ""));
        }
      });
      stdin.on("end", () => resolve(buf.replace(/\r?\n$/, "")));
      stdin.on("error", reject);
    });
  }
  return new Promise((resolve) => {
    process.stdout.write(question);
    stdin.setRawMode(true);
    stdin.resume();
    stdin.setEncoding("utf8");
    let value = "";
    const onData = (chunk: string) => {
      for (const ch of chunk) {
        if (ch === "\r" || ch === "\n" || ch === "\u0004") {
          stdin.setRawMode(false);
          stdin.pause();
          stdin.off("data", onData);
          process.stdout.write("\n");
          resolve(value);
          return;
        }
        if (ch === "\u0003") {
          stdin.setRawMode(false);
          process.stdout.write("\n");
          process.exit(130);
        }
        if (ch === "\u007f" || ch === "\b") value = value.slice(0, -1);
        else value += ch;
      }
    };
    stdin.on("data", onData);
  });
}

async function openDb(): Promise<{ db: Db; label: string }> {
  if (!process.env.DB_DRIVER && (process.env.SST_RESOURCE_Database || process.env.DSQL_ENDPOINT)) {
    process.env.DB_DRIVER = "dsql";
  }
  if (process.env.DB_DRIVER === "dsql") {
    const { createDsqlDb, resolveDsqlConfig } = await import("../src/lib/db/dsql");
    return { db: await createDsqlDb(), label: `DSQL ${resolveDsqlConfig().endpoint}` };
  }
  const path = await import("node:path");
  const { createPgliteDb } = await import("../src/lib/db/client");
  const dir = process.env.PGLITE_DIR ?? path.join(process.cwd(), "data", "pglite");
  return { db: await createPgliteDb(dir), label: `PGlite ${dir}` };
}

async function main() {
  const { values } = parseArgs({
    options: {
      email: { type: "string" },
      name: { type: "string" },
      reset: { type: "boolean", default: false },
      help: { type: "boolean", short: "h", default: false },
    },
  });
  if (values.help) usage();
  const email = normalizeEmail(values.email ?? "");
  if (!email) usage("--email is required");
  if (!isPlausibleEmail(email)) usage(`"${email}" doesn't look like an email address`);
  if (!values.reset && !values.name?.trim()) usage("--name is required for a new user");

  const { db, label } = await openDb();
  console.log(`Database: ${label}`);
  const existing = await findUserByEmail(db, email);
  if (existing && !values.reset)
    usage(`${email} already exists (use --reset to change the password)`);
  if (!existing && values.reset) usage(`${email} doesn't exist`);

  const password = await promptHidden("Password: ");
  const problem = passwordProblem(password);
  if (problem) usage(problem);
  if (process.stdin.isTTY) {
    const again = await promptHidden("Confirm password: ");
    if (again !== password) usage("Passwords don't match");
  }

  const passwordHash = await hashPassword(password);
  if (existing) {
    await updateUserPassword(db, existing.id, passwordHash);
    console.log(`Password updated for ${existing.name} <${existing.email}>`);
  } else {
    const user = await insertUser(db, { email, name: values.name!, passwordHash });
    console.log(`Created ${user.name} <${user.email}> (${user.id})`);
  }
}

main()
  .then(() => process.exit(0))
  .catch((err) => {
    console.error(err instanceof Error ? err.message : err);
    process.exit(1);
  });
