// Cost rollups: an issue's own cost plus all of its descendants' costs.
import type { CostRollup } from "@/lib/types";

type CostLike = {
  id: string;
  parentId: string | null;
  estCostCents: number | null;
  actualCostCents: number | null;
};

/**
 * Rollup for every issue. Null costs count as 0. Variance (actual - est) is summed only over
 * issues that have BOTH an estimate and an actual, so un-estimated spend doesn't skew it.
 * Defensive against parent cycles (each issue is counted at most once per rollup).
 */
export function computeRollups(issues: readonly CostLike[]): Map<string, CostRollup> {
  const children = new Map<string, CostLike[]>();
  for (const i of issues) {
    if (!i.parentId) continue;
    const list = children.get(i.parentId);
    if (list) list.push(i);
    else children.set(i.parentId, [i]);
  }

  const out = new Map<string, CostRollup>();
  for (const root of issues) {
    const total: CostRollup = { estCents: 0, actualCents: 0, varianceCents: 0 };
    const visited = new Set<string>();
    const stack: CostLike[] = [root];
    while (stack.length > 0) {
      const node = stack.pop()!;
      if (visited.has(node.id)) continue;
      visited.add(node.id);
      total.estCents += node.estCostCents ?? 0;
      total.actualCents += node.actualCostCents ?? 0;
      if (node.estCostCents != null && node.actualCostCents != null) {
        total.varianceCents += node.actualCostCents - node.estCostCents;
      }
      stack.push(...(children.get(node.id) ?? []));
    }
    out.set(root.id, total);
  }
  return out;
}

/** "$1,234.56" (or "-$12.00"). */
export function formatCents(cents: number): string {
  const sign = cents < 0 ? "-" : "";
  const abs = Math.abs(cents);
  const dollars = Math.floor(abs / 100).toLocaleString("en-US");
  return `${sign}$${dollars}.${String(abs % 100).padStart(2, "0")}`;
}
