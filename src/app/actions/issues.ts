"use server";
// CONTRACT: signatures fixed. Implementation owned by the data/logic work.
// Each action: requireUser(), validate with zod, call src/lib/repo, revalidatePath, return ActionResult.
import type { Issue, IssueInput, IssueLink, IssuePatch, LinkType } from "@/lib/types";
import type { ActionResult } from "./result";

const notYet = { ok: false as const, error: "Not implemented yet" };

export async function createIssueAction(input: IssueInput): Promise<ActionResult<Issue>> {
  void input;
  return notYet;
}
export async function updateIssueAction(
  id: string,
  patch: IssuePatch,
): Promise<ActionResult<Issue>> {
  void id;
  void patch;
  return notYet;
}
export async function deleteIssueAction(id: string): Promise<ActionResult> {
  void id;
  return notYet;
}
/** Place `id` between afterId and beforeId in the global rank order (either may be null). */
export async function moveIssueAction(
  id: string,
  afterId: string | null,
  beforeId: string | null,
): Promise<ActionResult<Issue>> {
  void id;
  void afterId;
  void beforeId;
  return notYet;
}
/** For "blocks": sourceId blocks targetId. A cycle returns ok:false with a readable error. */
export async function addLinkAction(
  sourceId: string,
  targetId: string,
  type: LinkType,
): Promise<ActionResult<IssueLink>> {
  void sourceId;
  void targetId;
  void type;
  return notYet;
}
export async function removeLinkAction(linkId: string): Promise<ActionResult> {
  void linkId;
  return notYet;
}
