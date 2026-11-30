import { eq } from "drizzle-orm";
import * as t from "@/lib/db/schema";
import { checkNewLink } from "@/lib/domain";
import type { IssueLink, LinkType } from "@/lib/types";
import { writeActivity } from "./activity";
import { inTransaction, isUniqueViolation, isUuid, nextTimestamp } from "./db";
import { CycleError, NotFoundError, ValidationError } from "./errors";
import { loadSnapshot, toLink } from "./snapshot";

const LINK_TYPES = new Set<LinkType>(["blocks", "relates"]);

/** For "blocks": sourceId blocks targetId. Throws CycleError for blocks cycles and self-blocks. */
export async function addLink(
  sourceId: string,
  targetId: string,
  type: LinkType,
  actorId: string,
): Promise<IssueLink> {
  if (!LINK_TYPES.has(type)) throw new ValidationError(`Unknown link type "${type}"`);
  try {
    return await inTransaction(async (tx) => {
      const snap = await loadSnapshot(tx);
      for (const x of [sourceId, targetId]) {
        if (!isUuid(x) || !snap.issuesById.has(x)) throw new NotFoundError("Issue not found");
      }
      const check = checkNewLink(snap.links, sourceId, targetId, type);
      if (!check.ok) {
        if (check.reason === "self") {
          if (type === "blocks") throw new CycleError([sourceId, sourceId]);
          throw new ValidationError("An issue can't be linked to itself");
        }
        if (check.reason === "duplicate")
          throw new ValidationError("Those issues are already linked");
        throw new CycleError(check.path);
      }

      const link: IssueLink = { id: crypto.randomUUID(), sourceId, targetId, type };
      await tx.insert(t.issueLinks).values({ ...link, createdAt: nextTimestamp() });
      await writeActivity(tx, [
        {
          issueId: sourceId,
          actorId,
          action: "link_added",
          field: type,
          newValue: targetId,
        },
        {
          issueId: targetId,
          actorId,
          action: "link_added",
          field: type,
          newValue: sourceId,
        },
      ]);
      return link;
    });
  } catch (err) {
    // Lost a race with an identical concurrent insert.
    if (isUniqueViolation(err, "issue_links_unique_idx")) {
      throw new ValidationError("Those issues are already linked");
    }
    throw err;
  }
}

export async function removeLink(linkId: string, actorId: string): Promise<void> {
  if (!isUuid(linkId)) throw new NotFoundError("Link not found");
  await inTransaction(async (tx) => {
    const [row] = await tx.select().from(t.issueLinks).where(eq(t.issueLinks.id, linkId));
    if (!row) throw new NotFoundError("Link not found");
    const link = toLink(row);
    const snap = await loadSnapshot(tx);
    await tx.delete(t.issueLinks).where(eq(t.issueLinks.id, linkId));
    await writeActivity(
      tx,
      [
        [link.sourceId, link.targetId],
        [link.targetId, link.sourceId],
      ]
        .filter(([self]) => snap.issuesById.has(self))
        .map(([self, other]) => ({
          issueId: self,
          actorId,
          action: "link_removed" as const,
          field: link.type,
          oldValue: other,
        })),
    );
  });
}
