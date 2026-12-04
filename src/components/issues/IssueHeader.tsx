"use client";

import Link from "next/link";
import { StatusPicker } from "./IssueStatusSelect";
import ActionsMenu from "./editor/ActionsMenu";
import { useIssueEditor } from "./editor/IssueEditor";
import { PriorityField, REPEAT_PRESETS, TitleField } from "./editor/fields";
import { itemHref } from "@/lib/routes";
import type { IssueType } from "@/lib/types";

interface Ref {
  id: string;
  title: string;
  type?: IssueType;
  slug?: string | null;
}

const chip =
  "inline-flex h-10 items-center gap-1.5 rounded-lg px-3 text-sm font-medium ring-1 ring-inset";

export default function IssueHeader({
  ancestors,
  blockers,
  mapHref,
  askClaude,
}: {
  /** Root project down to the direct parent. */
  ancestors: Ref[];
  /** Open tasks blocking this one. */
  blockers: Ref[];
  mapHref: string;
  /** The "Ask Claude" button (and its panel), first in the chip row. */
  askClaude?: React.ReactNode;
}) {
  const { issue, save } = useIssueEditor();
  const repeat = REPEAT_PRESETS.find((p) => p.days === issue.recurrenceDays)?.label;

  return (
    <header className="mb-6">
      <nav
        aria-label="Breadcrumb"
        className="mb-2 flex min-w-0 flex-wrap items-center gap-1.5 text-sm text-[var(--muted)]"
      >
        <Link href={issue.type === "epic" ? "/" : "/tasks"} className="hover:text-[var(--accent)]">
          {issue.type === "epic" ? "Projects" : "Tasks"}
        </Link>
        {ancestors.map((a) => (
          <span key={a.id} className="flex min-w-0 items-center gap-1.5">
            <span aria-hidden="true" className="text-[var(--border)]">
              /
            </span>
            <Link
              href={itemHref({ id: a.id, type: a.type ?? "task", slug: a.slug })}
              className="truncate hover:text-[var(--accent)]"
            >
              {a.title}
            </Link>
          </span>
        ))}
      </nav>

      <div className="flex items-start gap-3">
        <div className="min-w-0 flex-1">
          <TitleField />
        </div>
        <ActionsMenu />
      </div>

      <div className="mt-3 flex flex-wrap items-center gap-2">
        <StatusPicker size="lg" status={issue.status} onChange={(status) => save({ status })} />
        <PriorityField />
        {askClaude}
        <Link
          href={mapHref}
          className={`${chip} bg-[var(--surface)] text-[var(--ink)] ring-[var(--border)] hover:bg-[var(--bg)] hover:text-[var(--accent)]`}
        >
          <svg
            viewBox="0 0 20 20"
            aria-hidden="true"
            className="h-4 w-4 text-[var(--muted)]"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.7"
            strokeLinecap="round"
            strokeLinejoin="round"
          >
            <rect x="2" y="3" width="6" height="4" rx="1" />
            <rect x="12" y="13" width="6" height="4" rx="1" />
            <path d="M5 7v3a2 2 0 0 0 2 2h6v1" />
          </svg>
          Dependency map
        </Link>
        {blockers.length > 0 && (
          <a
            href="#dependencies"
            className={`${chip} bg-red-50 text-red-700 ring-red-200 hover:bg-red-100`}
            title={`Waiting on: ${blockers.map((b) => b.title).join(", ")}`}
          >
            <span aria-hidden="true">⛔</span>
            {blockers.length === 1 ? (
              <span className="max-w-56 truncate">Waiting on {blockers[0].title}</span>
            ) : (
              `Waiting on ${blockers.length} items`
            )}
          </a>
        )}
        {issue.onHold && (
          <span
            className={`${chip} bg-[var(--warn-soft)] text-[var(--warn)] ring-amber-200`}
            title={issue.onHoldReason ?? undefined}
          >
            <span aria-hidden="true">⏸</span> On hold
          </span>
        )}
        {issue.recurrenceDays != null && (
          <span className={`${chip} bg-[var(--accent-soft)] text-[var(--accent)] ring-transparent`}>
            <span aria-hidden="true">↻</span> {repeat ?? `Every ${issue.recurrenceDays} days`}
          </span>
        )}
      </div>
    </header>
  );
}
