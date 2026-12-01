"use client";

import { Fragment, useOptimistic, useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { updateIssueAction } from "@/app/actions/issues";
import { useRowLink } from "@/components/useRowLink";
import { itemHref } from "@/lib/routes";
import OrderSwitch from "@/components/issues/OrderSwitch";
import type { IssueStatus, IssueWithMeta } from "@/lib/types";
import { BLOCKED_BADGE, ON_HOLD_BADGE, formatCents } from "@/lib/ui";
import {
  expandableIds,
  isClosed,
  type ProjectGroup,
  type ProjectsSummary,
  type TaskOrder,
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
import {
  ProgressBar as MiniProgress,
  PriorityLabel,
  TABLE_HEAD_ROW,
  TD,
  TH,
  closedRow,
  toolbarButton,
} from "@/components/issues/bits";

type StatusOverrides = Record<string, IssueStatus>;

export default function ProjectsView({
  groups,
  summary,
  today,
  order = "due",
}: {
  groups: ProjectGroup[];
  summary: ProjectsSummary;
  /** Server's local date ("YYYY-MM-DD"), so server and client agree on what's overdue. */
  today: string;
  /** How each project's tasks are listed (the groups arrive already in this order). */
  order?: TaskOrder;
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
            <OrderSwitch
              order={{ current: order, dueHref: "/", manualHref: "/?order=manual" }}
              className="mr-auto"
            />
            <button type="button" onClick={expandAll} className={toolbarButton}>
              Expand all
            </button>
            <button type="button" onClick={collapseAll} className={toolbarButton}>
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
      <Tile
        label="Total estimated"
        value={summary.estCents ? budget.est : null}
        empty="No estimates yet"
      />
      <Tile
        label="Total spent"
        value={summary.actualCents ? budget.actual : null}
        empty="Nothing spent yet"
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
  empty,
  note,
  valueClass = "",
}: {
  label: string;
  /** null shows `empty` in quiet text instead. */
  value: string | null;
  empty?: string;
  note?: React.ReactNode;
  valueClass?: string;
}) {
  return (
    <div className="px-4 py-3">
      <div className="eyebrow">{label}</div>
      {value === null ? (
        <div className="mt-1 flex h-8 items-center text-sm text-[var(--muted)]">{empty}</div>
      ) : (
        <div className={`mt-1 text-2xl font-semibold tracking-tight ${valueClass}`}>{value}</div>
      )}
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
              href={itemHref(epic)}
              className="underline-offset-4 hover:text-[var(--accent)] hover:underline"
              title="Open project"
            >
              {epic.title}
            </Link>
          ) : (
            "No project"
          )
        }
      />

      <div className="grid grid-cols-2 gap-x-6 gap-y-3 border-b border-[var(--border)] px-4 py-3 text-sm sm:grid-cols-3 lg:grid-cols-5">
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
          <BudgetSummary rollup={stats.rollup} tone={budget.tone} variance={budget.variance} />
        </Stat>
        <Stat label="Due">
          {epic?.dueDate ? (
            <span className={DUE_CLASS[due]}>
              {formatDate(epic.dueDate, rows.today)}
              {due === "overdue" && " · overdue"}
            </span>
          ) : (
            <span className="text-[var(--muted)]">No due date</span>
          )}
        </Stat>
        <Stat label="Blocked">
          <span className="flex flex-wrap items-center gap-1">
            {stats.blocked > 0 ? (
              <Badge className={BLOCKED_BADGE}>{stats.blocked} blocked</Badge>
            ) : (
              stats.onHold === 0 && <span className="text-[var(--muted)]">Nothing blocked</span>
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
              <table className="w-full text-sm md:table-fixed">
                <thead>
                  {/* Same columns, order and look as the Tasks list. */}
                  <tr className={TABLE_HEAD_ROW}>
                    <th className={TH}>Task</th>
                    <th className={`w-32 ${TH}`}>Status</th>
                    <th className={`hidden w-32 md:table-cell ${TH}`}>Progress</th>
                    <th className={`hidden w-28 md:table-cell ${TH}`}>Priority</th>
                    <th className={`hidden w-28 md:table-cell ${TH}`}>Assignee</th>
                    <th className={`hidden w-24 md:table-cell ${TH}`}>Due</th>
                    <th className={`hidden w-24 text-right md:table-cell ${TH}`}>Est.</th>
                    <th className={`hidden w-24 text-right md:table-cell ${TH}`}>Actual</th>
                    <th className={`hidden w-24 md:table-cell ${TH}`}>
                      <span className="sr-only">Actions</span>
                    </th>
                  </tr>
                </thead>
                <tbody>
                  <TreeRows nodes={nodes} {...rows} />
                </tbody>
              </table>
            </div>
          )}
          <div className="flex items-center justify-between gap-3 border-t border-[var(--border)] px-4 py-2">
            <Link
              href={epic ? `/tasks/new?parent=${epic.id}` : "/tasks/new"}
              className="text-sm text-[var(--accent)] hover:underline"
            >
              + Add task
            </Link>
            {epic && (
              <Link
                href={`/graph?project=${epic.id}`}
                className="text-sm text-[var(--muted)] hover:text-[var(--accent)] hover:underline"
              >
                Dependency map
              </Link>
            )}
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
              className={`group/row cursor-pointer border-b border-[var(--border)] last:border-0 hover:bg-[var(--accent-soft)]/40 ${closedRow(
                status,
              )}`}
            >
              <td className={TD}>
                <div
                  className="flex min-w-0 items-center gap-1.5"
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
                  {/* Wraps like the Tasks list instead of cutting titles off. */}
                  <div className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1">
                    <Link
                      href={`/tasks/${issue.id}`}
                      className={`min-w-0 font-medium underline-offset-2 hover:text-[var(--accent)] hover:underline ${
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
                </div>
              </td>
              <td className={TD}>
                <StatusSelect
                  value={status}
                  label={`Status of ${issue.title}`}
                  disabled={rows.busyId === issue.id}
                  onChange={(s) => rows.onChangeStatus(issue, s)}
                />
              </td>
              {/* Empty values stay blank, like the Tasks list. */}
              <td className={`hidden w-32 md:table-cell ${TD}`}>
                {status !== "wont_do" && (status === "done" || issue.progressPct > 0) && (
                  <MiniProgress
                    pct={status === "done" ? 100 : issue.progressPct}
                    className="w-28"
                  />
                )}
              </td>
              <td className={`hidden md:table-cell ${TD}`}>
                <PriorityLabel priority={issue.priority} />
              </td>
              <td
                className={`hidden truncate whitespace-nowrap text-[var(--muted)] md:table-cell ${TD}`}
                title={issue.assigneeName ?? undefined}
              >
                {issue.assigneeName}
              </td>
              <td className={`hidden whitespace-nowrap md:table-cell ${TD} ${DUE_CLASS[due]}`}>
                {issue.dueDate && formatDate(issue.dueDate, rows.today)}
              </td>
              <td
                className={`hidden text-right whitespace-nowrap tabular-nums md:table-cell ${TD}`}
              >
                {issue.rollup.estCents > 0 && formatCents(issue.rollup.estCents)}
              </td>
              <td
                className={`hidden text-right whitespace-nowrap tabular-nums md:table-cell ${TD}`}
              >
                {issue.rollup.actualCents > 0 && formatCents(issue.rollup.actualCents)}
              </td>
              <td className={`hidden text-right whitespace-nowrap md:table-cell ${TD}`}>
                {/* Only on hover (or keyboard focus), so it doesn't repeat down every row. */}
                {issue.type === "task" && (
                  <Link
                    href={`/tasks/new?parent=${issue.id}`}
                    title={`Add a subtask to ${issue.title}`}
                    aria-label={`Add a subtask to ${issue.title}`}
                    className="rounded-md px-2 py-1 text-xs font-medium text-[var(--muted)] opacity-0 transition-opacity group-hover/row:opacity-100 hover:bg-[var(--accent-soft)] hover:text-[var(--accent)] focus-visible:opacity-100"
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

/** A project's money in words: what's estimated, what's spent, and how that compares. */
function BudgetSummary({
  rollup,
  tone,
  variance,
}: {
  rollup: { estCents: number; actualCents: number };
  tone: keyof typeof VARIANCE_CLASS;
  variance: string;
}) {
  const { estCents, actualCents } = rollup;
  if (!estCents && !actualCents)
    return <span className="text-[var(--muted)]">No estimate yet</span>;
  if (!actualCents) {
    return (
      <span>
        <span className="font-medium tabular-nums">{formatCents(estCents)}</span>
        <span className="text-[var(--muted)]"> estimated</span>
      </span>
    );
  }
  return (
    <span className="block">
      <span className="font-medium tabular-nums">{formatCents(actualCents)}</span>
      <span className="text-[var(--muted)]"> spent</span>
      <span className="block text-xs text-[var(--muted)]">
        {estCents > 0 && <>of {formatCents(estCents)} est.</>}
        {tone !== "none" && (
          <>
            {estCents > 0 && " · "}
            <span className={VARIANCE_CLASS[tone]}>{variance}</span>
          </>
        )}
      </span>
    </span>
  );
}
