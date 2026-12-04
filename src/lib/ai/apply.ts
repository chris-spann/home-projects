// Making a change Claude suggested (see src/lib/ai/tools.ts), as the person who pressed Apply.
// Re-checks against the item as it is now, since it may have changed since Claude looked.
import "server-only";
import { parseSteps, setStepsDone, stepsProgress } from "@/lib/domain/checklist";
import { issuePatchSchema } from "@/lib/domain/schemas";
import * as repo from "@/lib/repo";
import { parse } from "@/lib/repo/action-support";
import type { ChatProposal } from "@/lib/types";

export async function applyProposal(
  issueId: string,
  p: ChatProposal,
  actorId: string,
): Promise<void> {
  const detail = await repo.getIssueDetail(issueId);
  if (!detail) throw new repo.NotFoundError("Task not found");
  const issue = detail.issue;
  switch (p.kind) {
    case "update_item":
      await repo.updateIssue(issueId, parse(issuePatchSchema, p.patch), actorId);
      return;
    case "add_subtasks": {
      if (issue.type === "subtask") throw new repo.ValidationError("Subtasks can't have children");
      const type = issue.type === "epic" ? "task" : "subtask";
      for (const item of p.items) {
        await repo.createIssue(
          { type, title: item.title, description: item.description, parentId: issueId },
          actorId,
        );
      }
      return;
    }
    case "add_note":
      await repo.addNote(issueId, p.body, actorId);
      return;
    case "check_steps": {
      const count = parseSteps(issue.description).length;
      if (!issue.description || p.steps.some((s) => s > count)) {
        throw new repo.ValidationError("The description's steps have changed since Claude looked");
      }
      const description = setStepsDone(issue.description, p.steps, p.done);
      const progress = issue.progressFromChildren
        ? undefined
        : (stepsProgress(parseSteps(description)) ?? undefined);
      await repo.updateIssue(issueId, { description, progress }, actorId);
      return;
    }
    case "add_quote":
      await repo.addQuote(
        {
          issueId,
          vendorId: p.vendorId,
          amountCents: p.amountCents,
          status: "pending",
          notes: p.notes,
        },
        actorId,
      );
      return;
  }
}
