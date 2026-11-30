// Per-room and per-vendor counts for the catalog pages. Pure, client-safe.
import type { Issue, Quote } from "@/lib/types";
import { isClosed } from "./tree";

export interface RoomStats {
  openIssues: number;
  /** Sum of the open issues' own estimates (not rollups, so nothing is counted twice). */
  estCents: number;
}

export function roomStats(issues: Pick<Issue, "roomId" | "status" | "estCostCents">[]) {
  const stats = new Map<string, RoomStats>();
  for (const issue of issues) {
    if (!issue.roomId || isClosed(issue.status)) continue;
    const s = stats.get(issue.roomId) ?? { openIssues: 0, estCents: 0 };
    s.openIssues++;
    s.estCents += issue.estCostCents ?? 0;
    stats.set(issue.roomId, s);
  }
  return stats;
}

export interface VendorStats {
  openIssues: number;
  /** Total of accepted quotes; null when the vendor has none accepted. */
  acceptedCents: number | null;
}

export function vendorStats(
  issues: Pick<Issue, "status">[],
  quotes: Pick<Quote, "status" | "amountCents">[],
): VendorStats {
  const accepted = quotes.filter((q) => q.status === "accepted");
  return {
    openIssues: issues.filter((i) => !isClosed(i.status)).length,
    acceptedCents: accepted.length ? accepted.reduce((sum, q) => sum + q.amountCents, 0) : null,
  };
}
