// Drag-to-reorder: the dragged issue takes the dropped-on issue's slot.
//
// Neighbours are computed against the FULL rank-ordered list, not the visible rows: with a
// filter active the table shows a subset, and using visible neighbours would let the server
// place the issue between two rows that aren't adjacent in the real order.

export interface MovePlan {
  /** Issue that should end up immediately before the dragged one (null = start of list). */
  afterId: string | null;
  /** Issue that should end up immediately after the dragged one (null = end of list). */
  beforeId: string | null;
  /** The full rank order after the move, for optimistic rendering. */
  order: string[];
}

export function planMove(rankIds: string[], draggedId: string, targetId: string): MovePlan | null {
  if (draggedId === targetId) return null;
  const from = rankIds.indexOf(draggedId);
  const to = rankIds.indexOf(targetId);
  if (from === -1 || to === -1) return null;

  const order = [...rankIds];
  order.splice(from, 1);
  order.splice(to, 0, draggedId);

  const at = order.indexOf(draggedId);
  return {
    afterId: at > 0 ? order[at - 1] : null,
    beforeId: at < order.length - 1 ? order[at + 1] : null,
    order,
  };
}

/** Re-sort `rows` (a subset) to follow `order`; rows missing from `order` keep their place at the end. */
export function orderRows<T extends { id: string }>(rows: T[], order: string[]): T[] {
  const pos = new Map(order.map((id, i) => [id, i]));
  return [...rows].sort(
    (a, b) =>
      (pos.get(a.id) ?? Number.MAX_SAFE_INTEGER) - (pos.get(b.id) ?? Number.MAX_SAFE_INTEGER),
  );
}
