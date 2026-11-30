"use client";

import "@xyflow/react/dist/style.css";
import {
  Background,
  Controls,
  MarkerType,
  MiniMap,
  Panel,
  ReactFlow,
  ReactFlowProvider,
  useReactFlow,
  type Connection,
  type Edge,
  type EdgeTypes,
  type NodeMouseHandler,
  type NodeTypes,
  type OnBeforeDelete,
  type FitViewOptions,
} from "@xyflow/react";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useEffectEvent, useMemo, useState, useTransition } from "react";
import { addLinkAction, removeLinkAction } from "@/app/actions/issues";
import { useConfirm } from "@/components/useConfirm";
import { buildGraph, criticalPath, layoutGraph, NODE_STATES, type Positions } from "@/lib/graph";
import { issueKey, type IssueLink, type IssueWithMeta } from "@/lib/types";
import BlocksEdge, { edgeColor, RemoveLinkContext, type BlocksFlowEdge } from "./BlocksEdge";
import IssueNode, { type IssueFlowNode } from "./IssueNode";
import { STATE_COLOR, STATE_MINIMAP_COLOR } from "./theme";

export interface DependencyGraphProps {
  issues: IssueWithMeta[];
  links: IssueLink[];
  /** Preselected project (epic) id, e.g. from ?project= */
  initialEpicId?: string | null;
  /** Start with isolated issues visible (used when there are no links yet). */
  initialShowUnlinked?: boolean;
}

const nodeTypes: NodeTypes = { issue: IssueNode };
const edgeTypes: EdgeTypes = { blocks: BlocksEdge };

type Toast = { id: number; text: string; tone: "error" | "ok" };

export default function DependencyGraph(props: DependencyGraphProps) {
  return (
    <ReactFlowProvider>
      <GraphCanvas {...props} />
    </ReactFlowProvider>
  );
}

/** Layout only depends on which nodes/edges are visible, so key it on that. */
function layoutKeyOf(nodes: { id: string }[], edges: { source: string; target: string }[]) {
  return JSON.stringify({
    n: nodes.map((n) => n.id),
    e: edges.map((e) => [e.source, e.target]),
  });
}
function layoutFromKey(key: string): Positions {
  const { n, e } = JSON.parse(key) as { n: string[]; e: [string, string][] };
  return layoutGraph(
    n.map((id) => ({ id })),
    e.map(([source, target]) => ({ source, target })),
  );
}

const FIT_PADDING = "48px";

const formatDays = (d: number) => `${Math.round(d * 10) / 10}`;

function GraphCanvas({
  issues,
  links,
  initialEpicId = null,
  initialShowUnlinked = false,
}: DependencyGraphProps) {
  const router = useRouter();
  const { fitView } = useReactFlow();
  // On a phone, fitting the whole graph makes cards unreadably small. Keep a readable floor and
  // let people pan/pinch instead.
  const fitOptions = (): FitViewOptions => ({
    padding: FIT_PADDING,
    minZoom: typeof window !== "undefined" && window.innerWidth < 768 ? 0.7 : undefined,
  });
  const { confirm, dialog } = useConfirm();
  const [pending, startTransition] = useTransition();

  const [epicId, setEpicId] = useState<string | null>(initialEpicId);
  const [showCompleted, setShowCompleted] = useState(false);
  const [showUnlinked, setShowUnlinked] = useState(initialShowUnlinked);
  const [showCritical, setShowCritical] = useState(false);
  const [toast, setToast] = useState<Toast | null>(null);

  const showToast = useCallback((text: string, tone: Toast["tone"] = "error") => {
    setToast({ id: Date.now(), text, tone });
  }, []);
  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), toast.tone === "error" ? 6000 : 2500);
    return () => clearTimeout(t);
  }, [toast]);

  const epics = useMemo(
    () => issues.filter((i) => i.type === "epic").sort((a, b) => a.key - b.key),
    [issues],
  );
  const byId = useMemo(() => new Map(issues.map((i) => [i.id, i])), [issues]);

  const built = useMemo(
    () => buildGraph(issues, links, { epicId, showCompleted, showUnlinked }),
    [issues, links, epicId, showCompleted, showUnlinked],
  );
  const critical = useMemo(
    () =>
      criticalPath(
        built.nodes.map((n) => n.issue),
        links,
      ),
    [built, links],
  );
  const criticalNodes = useMemo(() => new Set(critical.ids), [critical]);
  const criticalLinks = useMemo(() => new Set(critical.linkIds), [critical]);
  const hasCriticalPath = critical.ids.length > 1;
  const highlight = showCritical && hasCriticalPath;

  const layoutKey = layoutKeyOf(built.nodes, built.edges);
  const positions = useMemo(() => layoutFromKey(layoutKey), [layoutKey]);

  const derivedNodes = useMemo<IssueFlowNode[]>(
    () =>
      built.nodes.map((n) => ({
        id: n.id,
        type: "issue",
        position: positions[n.id] ?? { x: 0, y: 0 },
        deletable: false,
        data: {
          issue: n.issue,
          state: n.state,
          ready: n.ready,
          critical: highlight && criticalNodes.has(n.id),
          dimmed: highlight && !criticalNodes.has(n.id),
        },
      })),
    [built, positions, highlight, criticalNodes],
  );
  const derivedEdges = useMemo<BlocksFlowEdge[]>(
    () =>
      built.edges.map((e) => {
        const onPath = highlight && criticalLinks.has(e.id);
        const data = {
          active: e.active,
          critical: onPath,
          dimmed: highlight && !onPath,
          label: `${keyOf(byId.get(e.source))} blocks ${keyOf(byId.get(e.target))}`,
        };
        return {
          id: e.id,
          type: "blocks",
          source: e.source,
          target: e.target,
          animated: e.active,
          data,
          markerEnd: {
            type: MarkerType.ArrowClosed,
            color: edgeColor(data, false),
            width: 18,
            height: 18,
          },
        };
      }),
    [built, highlight, criticalLinks, byId],
  );

  // React Flow needs node/edge state it can update (drag, selection, measurement). Re-sync it
  // from the derived data whenever that changes, keeping what the user did to it in between:
  // dragged positions survive until the layout itself changes.
  const [nodes, setNodes] = useState(derivedNodes);
  const [edges, setEdges] = useState(derivedEdges);
  const [syncedFrom, setSyncedFrom] = useState({ derivedNodes, derivedEdges, positions });
  if (syncedFrom.derivedNodes !== derivedNodes || syncedFrom.derivedEdges !== derivedEdges) {
    const relayout = syncedFrom.positions !== positions;
    const oldNodes = new Map(nodes.map((n) => [n.id, n]));
    const oldEdges = new Map(edges.map((e) => [e.id, e]));
    setSyncedFrom({ derivedNodes, derivedEdges, positions });
    setNodes(
      derivedNodes.map((n) => {
        const old = oldNodes.get(n.id);
        if (!old) return n;
        return {
          ...n,
          position: relayout ? n.position : old.position,
          measured: old.measured,
          selected: old.selected,
        };
      }),
    );
    setEdges(derivedEdges.map((e) => ({ ...e, selected: oldEdges.get(e.id)?.selected })));
  }

  // Re-frame when the set of visible things changes (filters, new link), not on every refresh.
  const refit = useEffectEvent(() => void fitView({ ...fitOptions(), duration: 250 }));
  useEffect(() => {
    const frame = requestAnimationFrame(refit);
    return () => cancelAnimationFrame(frame);
  }, [positions]);

  const onConnect = useCallback(
    (c: Connection) => {
      if (!c.source || !c.target || c.source === c.target) return;
      const label = `${keyOf(byId.get(c.source))} blocks ${keyOf(byId.get(c.target))}`;
      startTransition(async () => {
        const res = await addLinkAction(c.source, c.target, "blocks");
        if (!res.ok) {
          showToast(res.error);
          return;
        }
        showToast(`Linked: ${label}`, "ok");
        router.refresh();
      });
    },
    [byId, router, showToast],
  );

  const isValidConnection = useCallback(
    (c: Connection | Edge) =>
      c.source !== c.target &&
      !links.some((l) => l.type === "blocks" && l.sourceId === c.source && l.targetId === c.target),
    [links],
  );

  const removeLinks = useCallback(
    async (ids: string[]) => {
      if (ids.length === 0) return;
      const labels = ids.map((id) => edges.find((e) => e.id === id)?.data?.label ?? "this link");
      const ok = await confirm(
        ids.length === 1
          ? `Remove the dependency "${labels[0]}"?`
          : `Remove ${ids.length} dependencies?`,
      );
      if (!ok) return;
      startTransition(async () => {
        const results = await Promise.all(ids.map((id) => removeLinkAction(id)));
        const failed = results.find((r) => !r.ok);
        if (failed && !failed.ok) showToast(failed.error);
        else showToast(ids.length === 1 ? `Removed: ${labels[0]}` : "Removed", "ok");
        router.refresh();
      });
    },
    [confirm, edges, router, showToast],
  );
  const removeOne = useCallback((id: string) => void removeLinks([id]), [removeLinks]);

  // Delete/Backspace on a selected edge. We remove on the server and let the refresh drop the
  // edge, so React Flow is always told not to delete locally.
  const onBeforeDelete = useCallback<OnBeforeDelete<IssueFlowNode, BlocksFlowEdge>>(
    async ({ edges: doomed }) => {
      await removeLinks(doomed.map((e) => e.id));
      return false;
    },
    [removeLinks],
  );

  const onNodeClick = useCallback<NodeMouseHandler<IssueFlowNode>>(
    (event, node) => {
      // Clicking a handle is the start of a connection, not "open this issue".
      if ((event.target as HTMLElement).closest(".react-flow__handle")) return;
      router.push(`/issues/${node.id}`);
    },
    [router],
  );

  const counts = useMemo(() => {
    let ready = 0;
    let blocked = 0;
    for (const n of built.nodes) {
      if (n.ready) ready++;
      if (n.state === "blocked") blocked++;
    }
    return { total: built.nodes.length, ready, blocked };
  }, [built]);

  return (
    <RemoveLinkContext.Provider value={removeOne}>
      {dialog}
      <div className="mb-3 flex flex-wrap items-center gap-2">
        <label htmlFor="graph-epic" className="sr-only">
          Project
        </label>
        <select
          id="graph-epic"
          value={epicId ?? ""}
          onChange={(e) => setEpicId(e.target.value || null)}
          className="text-sm"
        >
          <option value="">All projects</option>
          {epics.map((e) => (
            <option key={e.id} value={e.id}>
              {issueKey(e.key)} · {e.title}
            </option>
          ))}
        </select>
        <FilterPill
          active={showCompleted}
          onClick={() => setShowCompleted((v) => !v)}
          label="Show completed"
        />
        <FilterPill
          active={showUnlinked}
          onClick={() => setShowUnlinked((v) => !v)}
          label="Show unlinked"
        />
        <FilterPill
          active={showCritical}
          onClick={() => setShowCritical((v) => !v)}
          label="Critical path"
          disabled={!hasCriticalPath}
          title={
            hasCriticalPath
              ? "Highlight the longest chain of open dependencies"
              : "Needs at least two open tasks linked by “blocks”"
          }
        />
        <button
          type="button"
          onClick={() => void fitView({ ...fitOptions(), duration: 250 })}
          className="rounded-full border border-[var(--border)] bg-[var(--surface)] px-3 py-1.5 text-xs text-[var(--muted)] transition-colors hover:border-[var(--accent)]"
        >
          ⤢ Fit view
        </button>

        <div className="ml-auto flex items-center gap-3 text-xs text-[var(--muted)]">
          {pending && <span>Saving…</span>}
          {highlight ? (
            <span className="font-medium text-[var(--accent)]">
              Critical path: {critical.ids.length} tasks · ~{formatDays(critical.totalDays)} days
            </span>
          ) : (
            <span>
              {counts.total} tasks · {counts.ready} ready · {counts.blocked} blocked
            </span>
          )}
        </div>
      </div>

      {critical.cycleIds.length > 0 && (
        <p className="mb-3 rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">
          {critical.cycleIds.length} tasks are in a circular dependency and were left out of the
          critical path: {critical.cycleIds.map((id) => keyOf(byId.get(id))).join(", ")}.
        </p>
      )}

      <div className="relative h-[calc(100vh-14rem)] min-h-[28rem] overflow-hidden rounded-xl border border-[var(--border)] bg-[var(--surface)]">
        {built.nodes.length === 0 ? (
          <div className="flex h-full items-center justify-center p-6 text-center text-sm text-[var(--muted)]">
            {showUnlinked && showCompleted
              ? "No tasks in this project yet."
              : "Nothing to show with these filters. Try “Show unlinked” or “Show completed”."}
          </div>
        ) : (
          <ReactFlow<IssueFlowNode, BlocksFlowEdge>
            nodes={nodes}
            edges={edges}
            nodeTypes={nodeTypes}
            edgeTypes={edgeTypes}
            onNodesChange={(changes) => setNodes((nds) => changes.applyTo(nds))}
            onEdgesChange={(changes) => setEdges((eds) => changes.applyTo(eds))}
            onConnect={onConnect}
            isValidConnection={isValidConnection}
            onBeforeDelete={onBeforeDelete}
            onNodeClick={onNodeClick}
            deleteKeyCode={["Backspace", "Delete"]}
            connectionRadius={36}
            connectionLineStyle={{ stroke: "#3a6b52", strokeWidth: 2 }}
            minZoom={0.2}
            maxZoom={1.75}
            fitView
            fitViewOptions={fitOptions()}
            className="bg-[var(--bg)]/40"
          >
            <Background gap={20} size={1} color="#e4e1da" />
            <Controls showInteractive={false} />
            <MiniMap<IssueFlowNode>
              pannable
              zoomable
              nodeColor={(n) => STATE_MINIMAP_COLOR[n.data.state]}
              nodeStrokeColor={(n) => (n.data.critical ? "#3a6b52" : "transparent")}
              nodeStrokeWidth={6}
              maskColor="rgba(247, 246, 243, 0.7)"
            />
            <Panel position="top-left">
              <Legend />
            </Panel>
          </ReactFlow>
        )}

        {toast && (
          <div
            key={toast.id}
            role={toast.tone === "error" ? "alert" : "status"}
            className={`absolute top-3 left-1/2 z-10 flex max-w-md -translate-x-1/2 items-start gap-3 rounded-lg border px-3 py-2 text-sm shadow-md ${
              toast.tone === "error"
                ? "border-red-200 bg-red-50 text-red-800"
                : "border-[var(--accent)]/30 bg-[var(--accent-soft)] text-[var(--accent)]"
            }`}
          >
            <span>{toast.text}</span>
            <button
              type="button"
              onClick={() => setToast(null)}
              aria-label="Dismiss"
              className="opacity-60 hover:opacity-100"
            >
              ✕
            </button>
          </div>
        )}
      </div>
      <p className="mt-2 text-xs text-[var(--muted)]">
        Drag from a card&apos;s right dot onto another card to say the first blocks the second.
        Click a line, then press Delete or ✕, to remove it. Click a card to open it.
      </p>
    </RemoveLinkContext.Provider>
  );
}

function keyOf(issue: IssueWithMeta | undefined) {
  return issue ? issueKey(issue.key) : "?";
}

function Legend() {
  return (
    <div className="flex flex-wrap items-center gap-x-3 gap-y-1 rounded-lg border border-[var(--border)] bg-[var(--surface)]/90 px-2.5 py-1.5 text-[11px] text-[var(--muted)] shadow-sm">
      {NODE_STATES.map((s) => (
        <span key={s.value} className="flex items-center gap-1.5">
          <span
            className="inline-block h-3 w-0 rounded-full border-l-4"
            style={{
              borderLeftColor: STATE_COLOR[s.value],
              borderLeftStyle: s.value === "on_hold" ? "dotted" : "solid",
            }}
          />
          {s.label}
        </span>
      ))}
      <span className="flex items-center gap-1.5">
        <svg width="18" height="6" aria-hidden>
          <line
            x1="0"
            y1="3"
            x2="18"
            y2="3"
            stroke="#a8a29e"
            strokeWidth="2"
            strokeDasharray="4 3"
          />
        </svg>
        Blocking
      </span>
      <span className="flex items-center gap-1.5">
        <svg width="18" height="6" aria-hidden>
          <line x1="0" y1="3" x2="18" y2="3" stroke="#3a6b52" strokeWidth="3" />
        </svg>
        Critical path
      </span>
    </div>
  );
}

function FilterPill({
  active,
  onClick,
  label,
  disabled,
  title,
}: {
  active: boolean;
  onClick: () => void;
  label: string;
  disabled?: boolean;
  title?: string;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      title={title}
      aria-pressed={active}
      className={`rounded-full border px-3 py-1.5 text-xs transition-colors disabled:cursor-not-allowed disabled:opacity-50 ${
        active
          ? "border-[var(--accent)] bg-[var(--accent)] text-white"
          : "border-[var(--border)] bg-[var(--surface)] text-[var(--muted)] hover:border-[var(--accent)]"
      }`}
    >
      {label}
    </button>
  );
}
