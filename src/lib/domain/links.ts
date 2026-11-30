// Link validation: self-links, duplicates, and "blocks" cycles. Computed in TypeScript over the
// household's (tiny) link set rather than with recursive SQL, which keeps it DSQL-friendly.
import type { LinkType } from "@/lib/types";

type LinkLike = { sourceId: string; targetId: string; type: LinkType };

export type LinkCheck =
  | { ok: true }
  | { ok: false; reason: "self" }
  | { ok: false; reason: "duplicate" }
  | { ok: false; reason: "cycle"; path: string[] };

/**
 * Shortest path from `from` to `to` following "blocks" edges (source -> target), as a list of
 * ids starting with `from` and ending with `to`; null if unreachable.
 */
export function findBlocksPath(
  links: readonly LinkLike[],
  from: string,
  to: string,
): string[] | null {
  const out = new Map<string, string[]>();
  for (const l of links) {
    if (l.type !== "blocks") continue;
    const list = out.get(l.sourceId);
    if (list) list.push(l.targetId);
    else out.set(l.sourceId, [l.targetId]);
  }
  const prev = new Map<string, string | null>([[from, null]]);
  const queue = [from];
  while (queue.length > 0) {
    const node = queue.shift()!;
    if (node === to) {
      const path: string[] = [];
      for (let n: string | null = to; n !== null; n = prev.get(n) ?? null) path.unshift(n);
      return path;
    }
    for (const next of out.get(node) ?? []) {
      if (prev.has(next)) continue;
      prev.set(next, node);
      queue.push(next);
    }
  }
  return null;
}

/**
 * Checks whether adding `sourceId -[type]-> targetId` is allowed.
 *  - Self-links are rejected for every type.
 *  - Duplicates are rejected. "relates" is undirected, so B relates A duplicates A relates B.
 *  - "blocks" links are rejected if target already (transitively) blocks source; the returned
 *    path reads in the direction of the new edge and closes the loop:
 *    [source, target, ..., source].
 *  - "relates" links are never cycle-checked.
 */
export function checkNewLink(
  links: readonly LinkLike[],
  sourceId: string,
  targetId: string,
  type: LinkType,
): LinkCheck {
  if (sourceId === targetId) return { ok: false, reason: "self" };
  const duplicate = links.some(
    (l) =>
      l.type === type &&
      ((l.sourceId === sourceId && l.targetId === targetId) ||
        (type === "relates" && l.sourceId === targetId && l.targetId === sourceId)),
  );
  if (duplicate) return { ok: false, reason: "duplicate" };
  if (type === "blocks") {
    const back = findBlocksPath(links, targetId, sourceId);
    if (back) return { ok: false, reason: "cycle", path: [sourceId, ...back] };
  }
  return { ok: true };
}

/** Every distinct "blocks" cycle in an existing link set (for data repair / diagnostics). */
export function findBlocksCycles(links: readonly LinkLike[]): string[][] {
  const cycles: string[][] = [];
  const seen = new Set<string>();
  const blocks = links.filter((l) => l.type === "blocks");
  for (const l of blocks) {
    const back = findBlocksPath(
      blocks.filter((x) => x !== l),
      l.targetId,
      l.sourceId,
    );
    if (!back) continue;
    const cycle = [l.sourceId, ...back];
    const signature = [...new Set(cycle)].sort().join(",");
    if (seen.has(signature)) continue;
    seen.add(signature);
    cycles.push(cycle);
  }
  return cycles;
}
