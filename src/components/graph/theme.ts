// Colours for graph node states. Hex values (not Tailwind classes) because the MiniMap and SVG
// edge markers need real colours.
import type { NodeState } from "@/lib/graph";

export const STATE_COLOR: Record<NodeState, string> = {
  ready: "var(--accent)",
  in_progress: "#d97706", // amber-600
  blocked: "#dc2626", // red-600
  on_hold: "var(--warn)",
  done: "#d6d3d1", // stone-300
};

/** MiniMap can't resolve CSS variables, so it gets literal colours. */
export const STATE_MINIMAP_COLOR: Record<NodeState, string> = {
  ready: "#3a6b52",
  in_progress: "#d97706",
  blocked: "#dc2626",
  on_hold: "#b7791f",
  done: "#e7e5e4",
};

export const EDGE_COLOR = {
  active: "#a8a29e", // stone-400
  inactive: "#d6d3d1", // stone-300
  critical: "#3a6b52", // --accent
  selected: "#23201b", // --ink
};
