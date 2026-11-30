"use server";
// CONTRACT: signatures fixed. Implementation owned by the data/logic work.
// Each action: requireUser(), validate with zod, call src/lib/repo, revalidatePath, return ActionResult.
import { deleteObjects } from "@/lib/s3";
import { requireUser } from "@/lib/auth/session";
import {
  idSchema,
  issueInputSchema,
  issuePatchSchema,
  linkTypeSchema,
  nullableIdSchema,
} from "@/lib/domain/schemas";
import * as repo from "@/lib/repo";
import { parse, runAction } from "@/lib/repo/action-support";
import type { Issue, IssueInput, IssueLink, IssuePatch, LinkType } from "@/lib/types";
import type { ActionResult } from "./result";

export async function createIssueAction(input: IssueInput): Promise<ActionResult<Issue>> {
  const user = await requireUser();
  return runAction("createIssue", () => repo.createIssue(parse(issueInputSchema, input), user.id));
}

export async function updateIssueAction(
  id: string,
  patch: IssuePatch,
): Promise<ActionResult<Issue>> {
  const user = await requireUser();
  return runAction("updateIssue", () =>
    repo.updateIssue(parse(idSchema, id), parse(issuePatchSchema, patch), user.id),
  );
}

export async function deleteIssueAction(id: string): Promise<ActionResult> {
  const user = await requireUser();
  return runAction("deleteIssue", async () => {
    const { deletedS3Keys } = await repo.deleteIssue(parse(idSchema, id), user.id);
    // Rows are gone; now remove the files. deleteObjects never throws (it logs failures).
    await deleteObjects(deletedS3Keys);
  });
}

/** Place `id` between afterId and beforeId in the global rank order (either may be null). */
export async function moveIssueAction(
  id: string,
  afterId: string | null,
  beforeId: string | null,
): Promise<ActionResult<Issue>> {
  const user = await requireUser();
  return runAction("moveIssue", () =>
    repo.moveIssue(
      parse(idSchema, id),
      parse(nullableIdSchema, afterId),
      parse(nullableIdSchema, beforeId),
      user.id,
    ),
  );
}

/** For "blocks": sourceId blocks targetId. A cycle returns ok:false with a readable error. */
export async function addLinkAction(
  sourceId: string,
  targetId: string,
  type: LinkType,
): Promise<ActionResult<IssueLink>> {
  const user = await requireUser();
  return runAction(
    "addLink",
    () =>
      repo.addLink(
        parse(idSchema, sourceId),
        parse(idSchema, targetId),
        parse(linkTypeSchema, type),
        user.id,
      ),
    ["/graph"],
  );
}

export async function removeLinkAction(linkId: string): Promise<ActionResult> {
  const user = await requireUser();
  return runAction("removeLink", () => repo.removeLink(parse(idSchema, linkId), user.id), [
    "/graph",
  ]);
}
