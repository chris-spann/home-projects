// Left-to-right layered layout with dagre. Returns top-left positions (React Flow's origin).
import dagre from "@dagrejs/dagre";

export interface LayoutOptions {
  nodeWidth?: number;
  nodeHeight?: number;
  rankdir?: "LR" | "TB" | "RL" | "BT";
  /** Gap between nodes in the same rank. */
  nodesep?: number;
  /** Gap between ranks. */
  ranksep?: number;
}

export const NODE_WIDTH = 232;
export const NODE_HEIGHT = 92;

export type Positions = Record<string, { x: number; y: number }>;

export function layoutGraph(
  nodes: { id: string }[],
  edges: { source: string; target: string }[],
  options: LayoutOptions = {},
): Positions {
  const {
    nodeWidth = NODE_WIDTH,
    nodeHeight = NODE_HEIGHT,
    rankdir = "LR",
    nodesep = 28,
    ranksep = 72,
  } = options;

  const g = new dagre.graphlib.Graph();
  g.setGraph({ rankdir, nodesep, ranksep, marginx: 16, marginy: 16 });
  g.setDefaultEdgeLabel(() => ({}));

  const ids = new Set<string>();
  for (const n of nodes) {
    if (ids.has(n.id)) continue;
    ids.add(n.id);
    g.setNode(n.id, { width: nodeWidth, height: nodeHeight });
  }
  for (const e of edges) {
    // dagre would silently create a zero-size node for an unknown endpoint; skip instead.
    if (!ids.has(e.source) || !ids.has(e.target) || e.source === e.target) continue;
    g.setEdge(e.source, e.target);
  }

  dagre.layout(g);

  const out: Positions = {};
  for (const id of ids) {
    const { x = 0, y = 0 } = g.node(id);
    out[id] = { x: x - nodeWidth / 2, y: y - nodeHeight / 2 };
  }
  return out;
}
