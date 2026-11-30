// Dependency/related link helpers for the issue detail page.
import type { Issue, IssueLink, LinkType } from "@/lib/types";
import { matchesSearch } from "./filter";

/** Direction as the user picks it, relative to the issue being viewed. */
export type LinkDirection = "blocked_by" | "blocks" | "relates";

export const LINK_DIRECTIONS: { value: LinkDirection; label: string }[] = [
  { value: "blocked_by", label: "Is blocked by" },
  { value: "blocks", label: "Blocks" },
  { value: "relates", label: "Relates to" },
];

/** Arguments for addLinkAction(sourceId, targetId, type). */
export function linkArgs(
  selfId: string,
  otherId: string,
  dir: LinkDirection,
): [sourceId: string, targetId: string, type: LinkType] {
  if (dir === "blocked_by") return [otherId, selfId, "blocks"];
  if (dir === "blocks") return [selfId, otherId, "blocks"];
  return [selfId, otherId, "relates"];
}

/** The raw link joining self and other in that direction ("relates" matches either way round). */
export function findLink(
  links: IssueLink[],
  selfId: string,
  otherId: string,
  dir: LinkDirection,
): IssueLink | undefined {
  if (dir === "relates") {
    return links.find(
      (l) =>
        l.type === "relates" &&
        ((l.sourceId === selfId && l.targetId === otherId) ||
          (l.sourceId === otherId && l.targetId === selfId)),
    );
  }
  const [sourceId, targetId] = linkArgs(selfId, otherId, dir);
  return links.find(
    (l) => l.type === "blocks" && l.sourceId === sourceId && l.targetId === targetId,
  );
}

/** Minimal issue shape the picker needs (keeps the client payload small). */
export type PickableIssue = Pick<Issue, "id" | "key" | "type" | "title" | "description" | "status">;

/** Issue picker results: matching issues not already excluded, closed ones last. */
export function searchIssues<T extends PickableIssue>(
  issues: T[],
  q: string,
  excludeIds: Iterable<string>,
  limit = 8,
): T[] {
  const excluded = new Set(excludeIds);
  const closed = (i: T) => (i.status === "done" || i.status === "wont_do" ? 1 : 0);
  return issues
    .filter((i) => !excluded.has(i.id) && matchesSearch(i, q))
    .sort((a, b) => closed(a) - closed(b))
    .slice(0, limit);
}
