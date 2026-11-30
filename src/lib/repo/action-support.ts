// Shared plumbing for server actions (src/app/actions/{issues,catalog}.ts). Lives outside the
// "use server" files because those may only export async actions.
import { revalidatePath } from "next/cache";
import { ZodError, type ZodType } from "zod";
import type { ActionResult } from "@/app/actions/result";
import { scopedLogger } from "@/lib/logger";
import { CycleError, NotFoundError, ValidationError } from "./errors";
import { getIssueTitles } from "./issues";

const log = scopedLogger("actions");

/** Parses `input` with `schema`, throwing ValidationError with a readable message. */
export function parse<T>(schema: ZodType<T>, input: unknown): T {
  const result = schema.safeParse(input);
  if (!result.success) throw new ValidationError(zodMessage(result.error));
  return result.data;
}

function zodMessage(err: ZodError): string {
  const issue = err.issues[0];
  if (!issue) return "Invalid input";
  // Our schemas carry human messages; zod's defaults don't name the field, so add it.
  const field = issue.path.join(".");
  const custom = /^[A-Z]/.test(issue.message) && !issue.message.startsWith("Invalid input");
  return custom || !field ? issue.message : `${field}: ${issue.message}`;
}

/**
 * "That would create a loop: “Paint” → “Drywall” → “Paint”" — titles, never internal keys
 * (issues that vanished are shown as "another issue").
 */
export async function describeCycle(err: CycleError): Promise<string> {
  const titles = await getIssueTitles(err.path);
  const label = (id: string) => {
    const title = titles.get(id);
    return title === undefined ? "another issue" : `“${title}”`;
  };
  if (err.path.length === 2 && err.path[0] === err.path[1]) {
    return `${label(err.path[0])} can't block itself`;
  }
  return `That would create a loop: ${err.path.map(label).join(" → ")}`;
}

export async function describeError(err: unknown, action: string): Promise<string> {
  if (err instanceof CycleError) {
    try {
      return await describeCycle(err);
    } catch {
      return err.message;
    }
  }
  if (err instanceof ValidationError || err instanceof NotFoundError) return err.message;
  if (err instanceof ZodError) return zodMessage(err);
  log.error(`${action} failed`, err);
  return "Something went wrong. Please try again.";
}

/**
 * Runs an action body: on success revalidates every page (the app is small and most pages
 * show derived state like "blocked"), on failure returns a readable { ok: false, error }.
 * Call requireUser() BEFORE this so auth redirects propagate.
 */
export async function runAction<T>(
  action: string,
  fn: () => Promise<T>,
  alsoRevalidate: string[] = [],
): Promise<ActionResult<T>> {
  try {
    const data = await fn();
    // The layout-wide revalidate already covers every route; extra paths are belt and braces.
    revalidatePath("/", "layout");
    for (const p of alsoRevalidate) revalidatePath(p);
    return { ok: true, data };
  } catch (err) {
    return { ok: false, error: await describeError(err, action) };
  }
}
