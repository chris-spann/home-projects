// Derived "blocked" state. Blocked is never stored: an issue is blocked while any issue
// that "blocks" it is still open (status not in CLOSED_STATUSES).
import { CLOSED_STATUSES, type IssueStatus, type LinkType } from "@/lib/types";

export interface BlockingState {
  blocked: boolean;
  /** Ids of open issues blocking this one. */
  openBlockerIds: string[];
  /** Ids of issues this one blocks (any status). */
  blockingIds: string[];
}

type StatusLike = { id: string; status: IssueStatus };
type LinkLike = { sourceId: string; targetId: string; type: LinkType };

export function isClosed(status: IssueStatus): boolean {
  return CLOSED_STATUSES.includes(status);
}

export function isOpen(status: IssueStatus): boolean {
  return !isClosed(status);
}

/**
 * Computes blocked/openBlockerIds/blockingIds for every issue. Links whose endpoints are
 * missing (shouldn't happen, but there are no FKs) are ignored.
 */
export function deriveBlocking(
  issues: readonly StatusLike[],
  links: readonly LinkLike[],
): Map<string, BlockingState> {
  const byId = new Map(issues.map((i) => [i.id, i]));
  const out = new Map<string, BlockingState>();
  for (const i of issues) out.set(i.id, { blocked: false, openBlockerIds: [], blockingIds: [] });

  for (const link of links) {
    if (link.type !== "blocks") continue;
    const source = byId.get(link.sourceId);
    const target = out.get(link.targetId);
    if (!source || !target) continue;
    out.get(source.id)!.blockingIds.push(link.targetId);
    if (isOpen(source.status)) {
      target.openBlockerIds.push(source.id);
      target.blocked = true;
    }
  }
  return out;
}
