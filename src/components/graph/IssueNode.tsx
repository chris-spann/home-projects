"use client";

import { Handle, Position, type Node, type NodeProps } from "@xyflow/react";
import { memo } from "react";
import type { NodeState } from "@/lib/graph";
import { ISSUE_STATUSES, type IssueWithMeta } from "@/lib/types";
import { ON_HOLD_BADGE, STATUS_COLOR, TYPE_GLYPH } from "@/lib/ui";
import { NODE_HEIGHT, NODE_WIDTH } from "@/lib/graph/layout";
import { STATE_COLOR } from "./theme";

export type IssueNodeData = {
  issue: IssueWithMeta;
  state: NodeState;
  ready: boolean;
  critical: boolean;
  dimmed: boolean;
};
export type IssueFlowNode = Node<IssueNodeData, "issue">;

const STATUS_LABEL = Object.fromEntries(ISSUE_STATUSES.map((s) => [s.value, s.label]));

const handleClass =
  "!h-2.5 !w-2.5 !border-2 !border-[var(--surface)] !bg-[var(--muted)] hover:!bg-[var(--accent)]";

function IssueNode({ data, selected }: NodeProps<IssueFlowNode>) {
  const { issue, state, critical, dimmed } = data;
  const done = state === "done";
  return (
    <div
      style={{
        width: NODE_WIDTH,
        height: NODE_HEIGHT,
        borderLeftColor: STATE_COLOR[state],
        // On hold and in progress are both warm colours; the dotted edge tells them apart.
        borderLeftStyle: state === "on_hold" ? "dotted" : "solid",
      }}
      className={`flex cursor-pointer flex-col justify-between rounded-xl border border-l-4 bg-[var(--surface)] px-3 py-2 text-left shadow-sm transition-opacity ${
        critical
          ? "border-[var(--accent)] ring-2 ring-[var(--accent)]/40"
          : selected
            ? "border-[var(--ink)]"
            : "border-[var(--border)]"
      } ${done ? "opacity-55" : ""} ${dimmed ? "opacity-40" : ""}`}
      title={issue.title}
    >
      <Handle
        type="target"
        position={Position.Left}
        className={handleClass}
        title="Drop here: the dragged card blocks this one"
      />
      <div className="flex items-center gap-2 text-xs">
        <span className="text-[var(--muted)]">
          {TYPE_GLYPH[issue.type]}{" "}
          {issue.type === "epic" ? "Project" : issue.type === "subtask" ? "Subtask" : "Task"}
        </span>
        <span className="ml-auto flex items-center gap-1">
          {issue.onHold && !done && (
            <span className={`rounded-full px-1.5 py-0.5 text-[10px] ${ON_HOLD_BADGE}`}>Hold</span>
          )}
          <span className={`rounded-full px-2 py-0.5 text-[10px] ${STATUS_COLOR[issue.status]}`}>
            {STATUS_LABEL[issue.status]}
          </span>
        </span>
      </div>
      <div className={`truncate text-sm font-medium ${done ? "text-[var(--muted)]" : ""}`}>
        {issue.title}
      </div>
      <div className="flex items-center gap-2 text-xs text-[var(--muted)]">
        <span className="truncate">{issue.assigneeName ?? "Unassigned"}</span>
        {!done && issue.progressPct > 0 && (
          <span className="shrink-0 tabular-nums">{issue.progressPct}%</span>
        )}
        <span className="ml-auto shrink-0">
          {issue.estDurationDays != null ? `${issue.estDurationDays}d` : "—"}
        </span>
      </div>
      <Handle
        type="source"
        position={Position.Right}
        className={handleClass}
        title="Drag to another card: this one blocks it"
      />
    </div>
  );
}

export default memo(IssueNode);
