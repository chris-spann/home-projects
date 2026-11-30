"use client";

import {
  BaseEdge,
  EdgeLabelRenderer,
  getBezierPath,
  type Edge,
  type EdgeProps,
} from "@xyflow/react";
import { createContext, memo, useContext } from "react";
import { EDGE_COLOR } from "./theme";

export type BlocksEdgeData = {
  active: boolean;
  critical: boolean;
  dimmed: boolean;
  label: string; // "“Demo” blocks “Drywall”", for the remove button / a11y
};
export type BlocksFlowEdge = Edge<BlocksEdgeData, "blocks">;

/** Lets the edge's ✕ button reach the graph's remove handler without putting functions in data. */
export const RemoveLinkContext = createContext<(edgeId: string) => void>(() => {});

export function edgeColor(data: BlocksEdgeData | undefined, selected: boolean | undefined) {
  if (selected) return EDGE_COLOR.selected;
  if (data?.critical) return EDGE_COLOR.critical;
  return data?.active ? EDGE_COLOR.active : EDGE_COLOR.inactive;
}

function BlocksEdge({
  id,
  sourceX,
  sourceY,
  targetX,
  targetY,
  sourcePosition,
  targetPosition,
  data,
  selected,
  markerEnd,
}: EdgeProps<BlocksFlowEdge>) {
  const removeLink = useContext(RemoveLinkContext);
  const [path, labelX, labelY] = getBezierPath({
    sourceX,
    sourceY,
    targetX,
    targetY,
    sourcePosition,
    targetPosition,
  });
  const width = data?.critical ? 3 : selected ? 2.5 : 1.75;

  return (
    <>
      <BaseEdge
        id={id}
        path={path}
        markerEnd={markerEnd}
        interactionWidth={24}
        style={{
          stroke: edgeColor(data, selected),
          strokeWidth: width,
          opacity: data?.dimmed ? 0.35 : 1,
        }}
      />
      {selected && (
        <EdgeLabelRenderer>
          <button
            type="button"
            onClick={() => removeLink(id)}
            aria-label={`Remove link: ${data?.label ?? "dependency"}`}
            title={`Remove: ${data?.label ?? "dependency"}`}
            className="nodrag nopan pointer-events-auto absolute flex h-6 w-6 items-center justify-center rounded-full border border-[var(--border)] bg-[var(--surface)] text-xs text-[var(--danger)] shadow hover:border-[var(--danger)]"
            style={{ transform: `translate(-50%, -50%) translate(${labelX}px, ${labelY}px)` }}
          >
            ✕
          </button>
        </EdgeLabelRenderer>
      )}
    </>
  );
}

export default memo(BlocksEdge);
