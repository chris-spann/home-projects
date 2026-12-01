"use client";

import { Fragment, useOptimistic, useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { updateIssueAction } from "@/app/actions/issues";
import { useRowLink } from "@/components/useRowLink";
import type { IssueStatus, IssueWithMeta } from "@/lib/types";
import { BLOCKED_BADGE, ON_HOLD_BADGE, TYPE_GLYPH, formatCents } from "@/lib/ui";
import {
  expandableIds,
  isClosed,
  type ProjectGroup,
  type ProjectsSummary,
  type TreeNode,
} from "@/lib/projects-view/tree";
import {
  DUE_CLASS,
  VARIANCE_CLASS,
  budgetDisplay,
  dueState,
  formatDate,
} from "@/lib/projects-view/format";
import SectionHeader from "./SectionHeader";
import StatusSelect from "./StatusSelect";
import ProgressBar from "./ProgressBar";
import { ProgressBar as MiniProgress, PriorityLabel } from "@/components/issues/bits";

type StatusOverrides = Record<string, IssueStatus>;

export default function ProjectsView({
  groups,
  summary,
  today,
}: {
  groups: ProjectGroup[];
  summary: ProjectsSummary;
  /** Server's local date ("YYYY-MM-DD"), so server and client agree on what's overdue. */
  today: string;
}) {
  const router = useRouter();
  const [, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  // Tasks start collapsed; finished projects start folded away.
  const [expanded, setExpanded] = useState<Set<string>>(() => new Set());
  const [collapsedGroups, setCollapsedGroups] = useState<Set<string>>(
    () => new Set(groups.filter((g) => g.epic && isClosed(g.epic.status)).map((g) => g.id)),
  );
  // Shows the new status immediately; falls back to server data once the refresh lands.
  const [overrides, applyOverride] = useOptimistic<
    StatusOverrides,
    { id: string; status: IssueStatus }
  >({}, (state, { id, status }) => ({ ...state, [id]: status }));

  const statusOf = (issue: IssueWithMeta) => overrides[issue.id] ?? issue.status;

  function changeStatus(issue: IssueWithMeta, status: IssueStatus) {
    setError(null);
    setBusyId(issue.id);
    startTransition(async () => {
      applyOverride({ id: issue.id, status });
      const res = await updateIssueAction(issue.id, { status });
      setBusyId(null);
      if (!res.ok) {
        setError(`Couldn't update “${issue.title}”: ${res.error}`);
        return;
      }
      router.refresh();
    });
  }

  const toggle = (set: Set<string>, id: string) => {
    const next = new Set(set);
    if (next.has(id)) next.delete(id);
    else next.add(id);
    return next;
  };

  function expandAll() {
    setCollapsedGroups(new Set());
    setExpanded(new Set(expandableIds(groups)));
  }
  // Mirror of expandAll: fold every project down to its header, and its tasks too.
  function collapseAll() {
    setExpanded(new Set());
    setCollapsedGroups(new Set(groups.map((g) => g.id)));
  }

  return (
    <div className="space-y-6">
      <SummaryStrip summary={summary} />

      {error && (
        <div
          role="alert"
          className="flex items-start justify-between gap-3 rounded-lg border border-[var(--danger)]/30 bg-[var(--danger)]/5 px-3 py-2 text-sm text-[var(--danger)]"
        >
          <span>{error}</span>
          <button
            type="button"
            onClick={() => setError(null)}
            aria-label="Dismiss"
            className="leading-none hover:opacity-70"
          >
            ✕
          </button>
        </div>
      )}

      {groups.length === 0 ? (
        <div className="py-16 text-center text-[var(--muted)]">
          No projects yet.{" "}
          <Link href="/projects/new" className="text-[var(--accent)] underline">
            Start your first one
          </Link>
          .
        </div>
      ) : (
        <>
          <div className="flex items-center justify-end gap-2">
            <Link
              href="/graph"
              className="mr-auto inline-flex items-center gap-1.5 rounded-lg border border-[var(--border)] bg-[var(--surface)] px-3 py-1.5 text-xs font-medium hover:border-[var(--accent)] hover:text-[var(--accent)]"
            >
              <span aria-hidden="true">⇢</span> Dependency map
            </Link>
            <button
              type="button"
              onClick={expandAll}
              className="rounded-lg border border-[var(--border)] bg-[var(--surface)] px-3 py-1.5 text-xs hover:bg-[var(--bg)]"
            >
              Expand all
            </button>
            <button
              type="button"
              onClick={collapseAll}
              className="rounded-lg border border-[var(--border)] bg-[var(--surface)] px-3 py-1.5 text-xs hover:bg-[var(--bg)]"
            >
              Collapse all
            </button>
          </div>

          {groups.map((g) => (
            <ProjectSection
              key={g.id}
              group={g}
              today={today}
              collapsed={collapsedGroups.has(g.id)}
              onToggleCollapsed={() => setCollapsedGroups((s) => toggle(s, g.id))}
              expanded={expanded}
              onToggleExpanded={(id) => setExpanded((s) => toggle(s, id))}
              statusOf={statusOf}
              busyId={busyId}
              onChangeStatus={changeStatus}
            />
          ))}
        </>
      )}
    </div>
  );
}

function SummaryStrip({ summary }: { summary: ProjectsSummary }) {
  const budget = budgetDisplay({
    estCents: summary.estCents,
    actualCents: summary.actualCents,
    varianceCents: summary.varianceCents,
  });
  return (
    <div className="grid grid-cols-2 divide-[var(--border)] rounded-xl border border-[var(--border)] bg-[var(--surface)] sm:grid-cols-4 sm:divide-x">
      <Tile label="Total estimated" value={budget.est} />
      <Tile
        label="Total actual"
        value={budget.actual}
        note={
          budget.tone !== "none" ? (
            <span className={VARIANCE_CLASS[budget.tone]}>{budget.variance}</span>
          ) : null
        }
      />
      <Tile label="Open items" value={String(summary.openItems)} />
      <Tile
        label="Blocked items"
        value={String(summary.blockedItems)}
        valueClass={summary.blockedItems > 0 ? "text-[var(--danger)]" : ""}
      />
    </div>
  );
}

function Tile({
  label,
  value,
  note,
  valueClass = "",
}: {
  label: string;
  value: string;
  note?: React.ReactNode;
  valueClass?: string;
}) {
  return (
    <div className="px-4 py-3">
      <div className="eyebrow">{label}</div>
      <div className={`mt-1 text-2xl font-semibold tracking-tight ${valueClass}`}>{value}</div>
      {note && <div className="text-xs">{note}</div>}
    </div>
  );
}

interface RowHandlers {
  today: string;
  expanded: Set<string>;
  onToggleExpanded: (id: string) => void;
  statusOf: (issue: IssueWithMeta) => IssueStatus;
  busyId: string | null;
  onChangeStatus: (issue: IssueWithMeta, status: IssueStatus) => void;
}

function ProjectSection({
  group,
  collapsed,
  onToggleCollapsed,
  ...rows
}: {
  group: ProjectGroup;
  collapsed: boolean;
  onToggleCollapsed: () => void;
} & RowHandlers) {
  const { epic, stats, color, nodes } = group;
  const budget = budgetDisplay(stats.rollup);
  const epicStatus = epic ? rows.statusOf(epic) : null;
  const due = epic ? dueState(epic.dueDate, rows.today, isClosed(epic.status)) : "none";
  const bodyId = `project-${group.id}`;

  return (
    <section className="overflow-hidden rounded-xl border border-[var(--border)] bg-[var(--surface)]">
      <SectionHeader
        color={color}
        count={stats.openTasks}
        countLabel={`${stats.openTasks} open task${stats.openTasks === 1 ? "" : "s"}`}
        before={
          <Disclosure
            open={!collapsed}
            onClick={onToggleCollapsed}
            controls={bodyId}
            label={collapsed ? "Expand project" : "Collapse project"}
            size="lg"
          />
        }
        title={
          epic ? (
            <Link
              href={`/projects/${epic.id}`}
              className="group inline-flex items-center gap-1.5 underline-offset-4 hover:text-[var(--accent)] hover:underline"
              title="Open project"
            >
              {epic.title}
              <span
                aria-hidden="true"
                className="text-[var(--muted)] transition-transform group-hover:translate-x-0.5 group-hover:text-[var(--accent)]"
              >
                →
              </span>
            </Link>
          ) : (
            "No project"
          )
        }
        after={
          epic ? (
            <>
              <Link
                href={`/graph?project=${epic.id}`}
                title="Dependency map for this project"
                className="shrink-0 rounded-md px-1.5 py-0.5 text-xs font-medium text-[var(--muted)] normal-case hover:bg-[var(--accent-soft)] hover:text-[var(--accent)]"
              >
                ⇢ Map
              </Link>
            </>
          ) : null
        }
      />

      <div className="grid grid-cols-2 gap-x-6 gap-y-3 border-b border-[var(--border)] px-4 py-3 text-sm sm:grid-cols-3 lg:grid-cols-6">
        <Stat label="Status">
          {epic && epicStatus ? (
            <StatusSelect
              value={epicStatus}
              label={`Status of ${epic.title}`}
              disabled={rows.busyId === epic.id}
              onChange={(s) => rows.onChangeStatus(epic, s)}
            />
          ) : (
            <span className="text-[var(--muted)]">Loose tasks</span>
          )}
        </Stat>
        <Stat label="Progress">
          <ProgressBar
            done={stats.done}
            total={stats.total}
            pct={stats.progressPct}
            color={color}
          />
        </Stat>
        <Stat label="Budget">
          <span>{budget.est}</span>
          <span className="text-[var(--muted)]"> est · </span>
          <span>{budget.actual}</span>
          <span className="text-[var(--muted)]"> actual</span>
        </Stat>
        <Stat label="Variance">
          <span className={VARIANCE_CLASS[budget.tone]}>{budget.variance}</span>
        </Stat>
        <Stat label="Due">
          <span className={DUE_CLASS[due]}>
            {formatDate(epic?.dueDate, rows.today)}
            {due === "overdue" && " · overdue"}
          </span>
        </Stat>
        <Stat label="Blocked">
          <span className="flex flex-wrap items-center gap-1">
            {stats.blocked > 0 ? (
              <Badge className={BLOCKED_BADGE}>{stats.blocked} blocked</Badge>
            ) : (
              <span className="text-[var(--muted)]">—</span>
            )}
            {stats.onHold > 0 && <Badge className={ON_HOLD_BADGE}>{stats.onHold} on hold</Badge>}
          </span>
        </Stat>
      </div>

      {!collapsed && (
        <div id={bodyId}>
          {nodes.length === 0 ? (
            <p className="px-4 py-4 text-sm text-[var(--muted)]">No tasks yet.</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-[var(--border)] text-left text-xs tracking-wide text-[var(--muted)] uppercase">
                    <th className="px-3 py-2">Task</th>
                    <th className="px-1.5 py-2">Status</th>
                    <th className="hidden px-1.5 py-2 md:table-cell">Progress</th>
                    <th className="hidden px-1.5 py-2 md:table-cell">Priority</th>
                    <th className="hidden px-1.5 py-2 md:table-cell">Assignee</th>
                    <th className="hidden px-1.5 py-2 text-right md:table-cell">Est.</th>
                    <th className="hidden px-1.5 py-2 text-right md:table-cell">Actual</th>
                    <th className="hidden px-1.5 py-2 md:table-cell">Due</th>
                    <th className="hidden w-20 px-1.5 py-2 md:table-cell"></th>
                  </tr>
                </thead>
                <tbody>
                  <TreeRows nodes={nodes} {...rows} />
                </tbody>
              </table>
            </div>
          )}
          <div className="border-t border-[var(--border)] px-4 py-2">
            <Link
              href={epic ? `/tasks/new?parent=${epic.id}` : "/tasks/new"}
              className="text-sm text-[var(--accent)] hover:underline"
            >
              + Add task
            </Link>
          </div>
        </div>
      )}
    </section>
  );
}

function Stat({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="min-w-0">
      <div className="eyebrow mb-1">{label}</div>
      <div>{children}</div>
    </div>
  );
}

function Badge({
  className,
  title,
  children,
}: {
  className: string;
  title?: string;
  children: React.ReactNode;
}) {
  return (
    <span
      title={title}
      className={`inline-block shrink-0 rounded-full px-2 py-0.5 text-[11px] font-medium whitespace-nowrap ${className}`}
    >
      {children}
    </span>
  );
}

function TreeRows({ nodes, ...rows }: { nodes: TreeNode[] } & RowHandlers) {
  const { rowProps } = useRowLink();
  return (
    <>
      {nodes.map((n) => {
        const { issue } = n;
        const status = rows.statusOf(issue);
        const closed = isClosed(status);
        const hasKids = n.children.length > 0;
        const open = rows.expanded.has(issue.id);
        const due = dueState(issue.dueDate, rows.today, closed);
        const blockers = issue.openBlockerIds.length;
        return (
          <Fragment key={issue.id}>
            <tr
              {...rowProps(`/tasks/${issue.id}`)}
              className={`cursor-pointer border-b border-[var(--border)] last:border-0 hover:bg-[var(--accent-soft)]/40 ${
                closed ? "text-[var(--muted)]" : ""
              }`}
            >
              <td className="px-3 py-2 align-middle">
                <div
                  className="flex min-w-0 items-center gap-1.5 md:min-w-64"
                  style={{ paddingLeft: `${n.depth * 1.25}rem` }}
                >
                  {hasKids ? (
                    <Disclosure
                      open={open}
                      onClick={() => rows.onToggleExpanded(issue.id)}
                      label={`${open ? "Collapse" : "Expand"} ${issue.title}`}
                    />
                  ) : (
                    <span className="w-7 shrink-0" aria-hidden="true" />
                  )}
                  <span className="shrink-0 text-xs text-[var(--muted)]" title={issue.type}>
                    {TYPE_GLYPH[issue.type]}
                  </span>
                  <Link
                    href={`/tasks/${issue.id}`}
                    className={`min-w-0 truncate font-medium underline-offset-2 hover:text-[var(--accent)] hover:underline ${
                      status === "wont_do" ? "line-through" : ""
                    }`}
                  >
                    {issue.title}
                  </Link>
                  {issue.blocked && !closed && (
                    <Badge
                      className={BLOCKED_BADGE}
                      title={`Waiting on ${blockers} open task${blockers === 1 ? "" : "s"}`}
                    >
                      Blocked
                    </Badge>
                  )}
                  {issue.onHold && !closed && (
                    <Badge className={ON_HOLD_BADGE} title={issue.onHoldReason ?? undefined}>
                      On hold
                    </Badge>
                  )}
                  {issue.childCount > 0 && (
                    <span
                      className="shrink-0 font-mono text-[11px] text-[var(--muted)]"
                      title="Subtasks done"
                    >
                      {issue.doneChildCount}/{issue.childCount}
                    </span>
                  )}
                </div>
              </td>
              <td className="px-1.5 py-2 align-middle">
                <StatusSelect
                  value={status}
                  label={`Status of ${issue.title}`}
                  disabled={rows.busyId === issue.id}
                  onChange={(s) => rows.onChangeStatus(issue, s)}
                />
              </td>
              <td className="hidden w-32 px-1.5 py-2 align-middle md:table-cell">
                {status === "done" ? (
                  <MiniProgress pct={100} />
                ) : status === "wont_do" || issue.progressPct === 0 ? (
                  <span className="text-[var(--muted)]">—</span>
                ) : (
                  <MiniProgress pct={issue.progressPct} />
                )}
              </td>
              <td className="hidden px-1.5 py-2 align-middle md:table-cell">
                <PriorityLabel priority={issue.priority} />
              </td>
              <td className="hidden px-1.5 py-2 align-middle whitespace-nowrap text-[var(--muted)] md:table-cell">
                {issue.assigneeName ?? "—"}
              </td>
              <td className="hidden px-1.5 py-2 text-right align-middle whitespace-nowrap md:table-cell">
                {formatCents(issue.rollup.estCents || null)}
              </td>
              <td className="hidden px-1.5 py-2 text-right align-middle whitespace-nowrap md:table-cell">
                {formatCents(issue.rollup.actualCents || null)}
              </td>
              <td
                className={`hidden px-1.5 py-2 align-middle whitespace-nowrap md:table-cell ${DUE_CLASS[due]}`}
              >
                {formatDate(issue.dueDate, rows.today)}
              </td>
              <td className="hidden px-1.5 py-2 text-right align-middle whitespace-nowrap md:table-cell">
                {issue.type === "task" && (
                  <Link
                    href={`/tasks/new?parent=${issue.id}`}
                    title={`Add a subtask to ${issue.title}`}
                    className="rounded-md px-1.5 py-1 text-xs text-[var(--muted)] hover:bg-[var(--accent-soft)] hover:text-[var(--accent)]"
                  >
                    + Subtask
                  </Link>
                )}
              </td>
            </tr>
            {hasKids && open && <TreeRows nodes={n.children} {...rows} />}
          </Fragment>
        );
      })}
    </>
  );
}

/** Expand/collapse toggle: a chevron that turns, in a hit area big enough for a thumb. */
function Disclosure({
  open,
  onClick,
  label,
  controls,
  size = "md",
}: {
  open: boolean;
  onClick: () => void;
  label: string;
  controls?: string;
  size?: "md" | "lg";
}) {
  const box = size === "lg" ? "h-8 w-8 -ml-2" : "h-7 w-7 -ml-1.5";
  const icon = size === "lg" ? "h-5 w-5" : "h-4 w-4";
  return (
    <button
      type="button"
      data-no-row-link
      onClick={onClick}
      aria-expanded={open}
      aria-controls={controls}
      aria-label={label}
      title={label}
      className={`${box} inline-flex shrink-0 items-center justify-center rounded-md text-[var(--muted)] transition-colors hover:bg-[var(--accent-soft)] hover:text-[var(--ink)] focus-visible:outline-2 focus-visible:outline-[var(--accent)]`}
    >
      <svg
        viewBox="0 0 20 20"
        aria-hidden="true"
        className={`${icon} transition-transform duration-150 ${open ? "rotate-90" : ""}`}
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
      >
        <path d="M7.5 5l5 5-5 5" />
      </svg>
    </button>
  );
}
