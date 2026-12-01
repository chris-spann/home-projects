"use client";

import { useEffect, useOptimistic, useRef, useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { moveIssueAction } from "@/app/actions/issues";
import { saveIssueColumnsAction } from "@/app/actions/settings";
import {
  DEFAULT_COLUMNS,
  visibleColumns,
  type ColumnId,
  type ColumnPref,
} from "@/lib/issues-view/columns";
import type { IssueWithMeta } from "@/lib/types";
import { formatCents } from "@/lib/ui";
import { isClosed } from "@/lib/issues-view/filter";
import { formatDate, isOverdue } from "@/lib/issues-view/format";
import type { SortKey } from "@/lib/issues-view/params";
import { orderRows, planMove } from "@/lib/issues-view/reorder";
import { useRowLink } from "@/components/useRowLink";
import {
  BlockedBadge,
  OnHoldBadge,
  PriorityGlyph,
  PriorityLabel,
  ProgressBar,
  TypeGlyph,
} from "./bits";
import ColumnsMenu from "./ColumnsMenu";
import IssueStatusSelect from "./IssueStatusSelect";
import { itemHref } from "@/lib/routes";

/** A list row plus the bits of other tasks it displays. Built by the page. */
export interface IssueRow {
  issue: IssueWithMeta;
  /** Titles of the open tasks blocking this one. */
  blockers: string[];
  parent: { id: string; title: string; type: IssueWithMeta["type"] } | null;
}

const th = "px-1.5 py-2";
const td = "px-1.5 py-2 align-middle";

export default function IssueTable({
  rows,
  columns,
  rankIds,
  sort,
  today,
  filtered,
  hint,
}: {
  rows: IssueRow[];
  /** The signed-in user's saved column order/visibility (desktop table only). */
  columns: ColumnPref[];
  /** Every issue id in rank order — drag neighbours are computed against this, not `rows`. */
  rankIds: string[];
  sort: SortKey;
  today: string;
  /** True when filters are active (changes the empty-state copy). */
  filtered: boolean;
  /** Replaces the default "nothing matches" copy. */
  hint?: string;
}) {
  const router = useRouter();
  const [order, setOrder] = useOptimistic(rankIds);
  const [, startTransition] = useTransition();
  const [draggingId, setDraggingId] = useState<string | null>(null);
  const [dropTargetId, setDropTargetId] = useState<string | null>(null);
  // Drags may only start from the left (rank/⠿) cell. Rows stay draggable so the browser can
  // begin a drag, but onDragStart cancels any drag that didn't start in the handle cell; a plain
  // click anywhere else in the row opens the issue.
  const handleDownId = useRef<string | null>(null);
  const { rowProps } = useRowLink();
  const [error, setError] = useState<string | null>(null);
  const [prefs, setPrefs] = useState(columns);
  const saveTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(
    () => () => {
      if (saveTimer.current) clearTimeout(saveTimer.current);
    },
    [],
  );

  // Apply immediately; save after a short pause so a burst of ↑/↓ clicks is one write.
  function changeColumns(next: ColumnPref[]) {
    setPrefs(next);
    if (saveTimer.current) clearTimeout(saveTimer.current);
    saveTimer.current = setTimeout(async () => {
      const res = await saveIssueColumnsAction(next);
      if (!res.ok) setError(res.error);
    }, 500);
  }
  const cols = visibleColumns(prefs);

  // Reordering only makes sense while the list is in rank order.
  const draggable = sort === "rank";
  const shown = draggable
    ? orderRows(
        rows.map((r) => ({ ...r, id: r.issue.id })),
        order,
      )
    : rows;

  function drop(draggedId: string, targetId: string) {
    const plan = planMove(order, draggedId, targetId);
    if (!plan) return;
    setError(null);
    startTransition(async () => {
      setOrder(plan.order);
      const res = await moveIssueAction(draggedId, plan.afterId, plan.beforeId);
      if (!res.ok) setError(res.error);
      else router.refresh();
    });
  }

  if (rows.length === 0) {
    return (
      <div className="py-16 text-center text-[var(--muted)]">
        {filtered ? (
          (hint ?? "Nothing matches these filters.")
        ) : (
          <>
            No tasks yet.{" "}
            <Link href="/tasks/new" className="text-[var(--accent)] underline">
              Add your first one
            </Link>
            .
          </>
        )}
      </div>
    );
  }

  return (
    <div>
      {error && <p className="mb-2 text-sm text-[var(--danger)]">{error}</p>}
      {/* Phones: one card per issue. Reordering is desktop-only (drag and drop needs a mouse). */}
      <ul className="divide-y divide-[var(--border)] overflow-hidden rounded-xl border border-[var(--border)] bg-[var(--surface)] md:hidden">
        {shown.map(({ issue: i, blockers, parent }) => {
          const closed = isClosed(i.status);
          const overdue = isOverdue(i, today);
          return (
            <li
              key={i.id}
              {...rowProps(`/tasks/${i.id}`)}
              className={`cursor-pointer px-3 py-3 active:bg-[var(--accent-soft)]/60 ${
                closed ? "bg-stone-50 text-[var(--muted)] opacity-60" : ""
              }`}
            >
              <div className="flex items-start gap-2">
                <div className="min-w-0 flex-1">
                  {parent && (
                    <div className="flex items-center gap-1 truncate text-xs text-[var(--muted)]">
                      <TypeGlyph type={parent.type} />
                      {parent.title}
                    </div>
                  )}
                  <Link href={`/tasks/${i.id}`} className="mt-0.5 block font-medium">
                    {i.title}
                    {i.childCount > 0 && (
                      <span className="ml-1.5 font-mono text-[11px] font-normal text-[var(--muted)]">
                        {i.doneChildCount}/{i.childCount}
                      </span>
                    )}
                  </Link>
                </div>
                <IssueStatusSelect
                  issueId={i.id}
                  status={i.status}
                  label={`Status of ${i.title}`}
                />
              </div>
              {!closed && i.progressPct > 0 && (
                <ProgressBar pct={i.progressPct} className="mt-2 w-full" />
              )}
              <div className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-[var(--muted)]">
                <PriorityGlyph priority={i.priority} />
                <BlockedBadge blockers={blockers} />
                {i.onHold && <OnHoldBadge reason={i.onHoldReason} />}
                {i.roomName && <span>{i.roomName}</span>}
                {i.assigneeName && <span>{i.assigneeName}</span>}
                {i.dueDate && (
                  <span className={overdue ? "font-medium text-[var(--danger)]" : ""}>
                    Due {formatDate(i.dueDate, today)}
                  </span>
                )}
                {(i.estCostCents != null || i.actualCostCents != null) && (
                  <span className="ml-auto">
                    {formatCents(i.actualCostCents ?? i.estCostCents)}
                    {i.actualCostCents == null && " est."}
                  </span>
                )}
              </div>
            </li>
          );
        })}
      </ul>
      <div className="hidden overflow-x-auto rounded-xl border border-[var(--border)] bg-[var(--surface)] md:block">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b border-[var(--border)] text-left text-xs tracking-wide text-[var(--muted)] uppercase">
              {draggable && <th className={`w-12 ${th}`}>Rank</th>}
              {cols.map((c) => (
                <th key={c.id} className={`${th} ${c.align === "right" ? "text-right" : ""}`}>
                  {c.label}
                </th>
              ))}
              <th className={`w-px ${th} text-right`}>
                <ColumnsMenu
                  prefs={prefs}
                  onChange={changeColumns}
                  onReset={() => changeColumns(DEFAULT_COLUMNS.map((c) => ({ ...c })))}
                />
              </th>
            </tr>
          </thead>
          <tbody>
            {shown.map(({ issue: i, blockers, parent }, idx) => {
              const closed = isClosed(i.status);
              const overdue = isOverdue(i, today);
              return (
                <tr
                  key={i.id}
                  {...rowProps(`/tasks/${i.id}`)}
                  draggable={draggable}
                  onDragStart={(e) => {
                    if (handleDownId.current !== i.id) {
                      e.preventDefault();
                      return;
                    }
                    setDraggingId(i.id);
                    e.dataTransfer.effectAllowed = "move";
                    // Firefox won't start a drag without data set.
                    e.dataTransfer.setData("text/plain", i.id);
                  }}
                  onDragEnd={() => {
                    handleDownId.current = null;
                    setDraggingId(null);
                    setDropTargetId(null);
                  }}
                  onDragOver={(e) => {
                    if (!draggingId || draggingId === i.id) return;
                    e.preventDefault();
                    e.dataTransfer.dropEffect = "move";
                    setDropTargetId(i.id);
                  }}
                  onDragLeave={() => setDropTargetId((cur) => (cur === i.id ? null : cur))}
                  onDrop={(e) => {
                    e.preventDefault();
                    const draggedId = draggingId ?? e.dataTransfer.getData("text/plain");
                    handleDownId.current = null;
                    setDraggingId(null);
                    setDropTargetId(null);
                    if (draggedId) drop(draggedId, i.id);
                  }}
                  className={`cursor-pointer border-b border-[var(--border)] last:border-0 hover:bg-[var(--accent-soft)]/40 ${
                    closed ? "bg-stone-50 text-[var(--muted)] opacity-60" : ""
                  } ${draggingId === i.id ? "opacity-40" : ""} ${
                    dropTargetId === i.id
                      ? "outline-2 -outline-offset-2 outline-[var(--accent)] outline-solid"
                      : ""
                  }`}
                >
                  {draggable && (
                    // The whole left cell is the drag handle; the rest of the row opens the issue.
                    <td
                      data-no-row-link
                      className={`${td} group/handle cursor-grab active:cursor-grabbing`}
                      title="Drag to reorder"
                      onPointerDown={() => (handleDownId.current = i.id)}
                      onPointerUp={() => (handleDownId.current = null)}
                    >
                      <div className="flex items-center gap-1 text-xs text-[var(--muted)] select-none">
                        <span
                          aria-label="Drag to reorder"
                          className="rounded px-0.5 group-hover/handle:bg-[var(--accent-soft)] group-hover/handle:text-[var(--accent)]"
                        >
                          ⠿
                        </span>
                        <span className="w-5">{idx + 1}</span>
                      </div>
                    </td>
                  )}
                  {cols.map((c) => (
                    <Cell
                      key={c.id}
                      id={c.id}
                      row={{ issue: i, blockers, parent }}
                      today={today}
                      overdue={overdue}
                    />
                  ))}
                  <td className={td} />
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}

/** One table cell for a configurable column. */
function Cell({
  id,
  row: { issue: i, blockers, parent },
  today,
  overdue,
}: {
  id: ColumnId;
  row: IssueRow;
  today: string;
  overdue: boolean;
}) {
  const muted = `${td} whitespace-nowrap text-[var(--muted)]`;
  switch (id) {
    case "title":
      return (
        <td className={td}>
          <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
            <Link
              href={`/tasks/${i.id}`}
              className="font-medium underline-offset-2 hover:text-[var(--accent)] hover:underline"
            >
              {i.title}
            </Link>
            <BlockedBadge blockers={blockers} />
            {i.onHold && <OnHoldBadge reason={i.onHoldReason} />}
            {i.childCount > 0 && (
              <span
                className="font-mono text-[11px] text-[var(--muted)]"
                title={`${i.doneChildCount} of ${i.childCount} children done`}
              >
                {i.doneChildCount}/{i.childCount}
              </span>
            )}
          </div>
          {parent && (
            <Link
              href={itemHref(parent)}
              className="mt-0.5 flex items-center gap-1 text-xs text-[var(--muted)] hover:text-[var(--accent)]"
            >
              <TypeGlyph type={parent.type} />
              {parent.title}
            </Link>
          )}
        </td>
      );
    case "status":
      return (
        <td className={td}>
          <IssueStatusSelect issueId={i.id} status={i.status} label={`Status of ${i.title}`} />
        </td>
      );
    case "progress":
      return (
        <td className={`${td} w-32`}>
          {i.status === "wont_do" || i.progressPct === 0 ? (
            <span className="text-[var(--muted)]">—</span>
          ) : (
            <ProgressBar pct={i.progressPct} className="w-28" />
          )}
        </td>
      );
    case "priority":
      return (
        <td className={td}>
          <PriorityLabel priority={i.priority} />
        </td>
      );
    case "room":
      return <td className={muted}>{i.roomName ?? "—"}</td>;
    case "assignee":
      return <td className={muted}>{i.assigneeName ?? "—"}</td>;
    case "contractor":
      return <td className={muted}>{i.vendorName ?? "—"}</td>;
    case "start":
      return <td className={muted}>{formatDate(i.startDate, today)}</td>;
    case "due":
      return (
        <td
          className={`${td} whitespace-nowrap ${
            overdue ? "font-medium text-[var(--danger)]" : "text-[var(--muted)]"
          }`}
          title={overdue ? "Overdue" : undefined}
        >
          {formatDate(i.dueDate, today)}
        </td>
      );
    case "est":
      return (
        <td className={`${td} text-right whitespace-nowrap`}>{formatCents(i.estCostCents)}</td>
      );
    case "actual":
      return (
        <td className={`${td} text-right whitespace-nowrap`}>{formatCents(i.actualCostCents)}</td>
      );
    case "updated":
      return <td className={muted}>{formatDate(i.updatedAt.slice(0, 10), today)}</td>;
  }
}
