"use client";

import { useRef, useState } from "react";
import Link from "next/link";
import Picker, { Chevron, type PickerOption } from "@/components/ui/Picker";
import StatusIcon from "@/components/ui/StatusIcon";
import { useRouter } from "next/navigation";
import {
  ISSUE_STATUSES,
  ISSUE_TYPES,
  type IssueType,
  type Room,
  type User,
  type Vendor,
} from "@/lib/types";
import type { StatusCounts } from "@/lib/issues-view/filter";
import {
  DEFAULT_LIST_PARAMS,
  SORT_OPTIONS,
  VIEW_OPTIONS,
  hasActiveFilters,
  listHref,
  type ListParams,
  type SortKey,
} from "@/lib/issues-view/params";

const ALL = "__all__";

const chipClass = (active: boolean) =>
  `inline-flex h-9 shrink-0 items-center gap-1.5 rounded-lg px-3 text-sm whitespace-nowrap ring-1 ring-inset transition-colors ${
    active
      ? "bg-[var(--accent-soft)] font-medium text-[var(--accent)] ring-[var(--accent)]/40"
      : "bg-[var(--surface)] text-[var(--ink)] ring-[var(--border)] hover:bg-[var(--bg)]"
  }`;

/** One filter: a chip that opens the shared picker. */
function FilterChip<V extends string>({
  label,
  value,
  allLabel,
  options,
  onChange,
}: {
  label: string;
  value: V | null;
  allLabel: string;
  options: PickerOption<V>[];
  onChange: (next: V | null) => void;
}) {
  const current = options.find((o) => o.value === value);
  return (
    <Picker<string>
      value={value ?? ALL}
      options={[{ value: ALL, label: allLabel }, ...options]}
      onChange={(v) => onChange(v === ALL ? null : (v as V))}
      label={label}
      className={chipClass(!!current)}
    >
      {current?.icon}
      {current ? current.label : label}
      <Chevron />
    </Picker>
  );
}

export default function IssueFilters({
  params,
  counts,
  rooms,
  users,
  vendors = [],
}: {
  params: ListParams;
  counts: StatusCounts;
  rooms: Room[];
  users: User[];
  /** Contractors can be assignees too. */
  vendors?: Vendor[];
}) {
  const router = useRouter();
  const [q, setQ] = useState(params.q);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const go = (patch: Partial<ListParams>) =>
    router.replace(listHref(params, patch), { scroll: false });

  function onSearchChange(value: string) {
    setQ(value);
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => go({ q: value }), 300);
  }

  function clearFilters() {
    if (timer.current) clearTimeout(timer.current);
    setQ("");
    router.replace(
      listHref({ ...DEFAULT_LIST_PARAMS, sort: params.sort, showDone: params.showDone }),
      {
        scroll: false,
      },
    );
  }

  return (
    <div className="mb-4 space-y-3">
      <div className="flex flex-wrap items-center gap-2">
        <form
          className="relative w-full md:w-64"
          role="search"
          onSubmit={(e) => {
            e.preventDefault();
            if (timer.current) clearTimeout(timer.current);
            go({ q });
          }}
        >
          <svg
            viewBox="0 0 16 16"
            aria-hidden="true"
            className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-[var(--muted)]"
          >
            <circle cx="7" cy="7" r="4.5" fill="none" stroke="currentColor" strokeWidth="1.5" />
            <path
              d="m10.5 10.5 3 3"
              stroke="currentColor"
              strokeWidth="1.5"
              strokeLinecap="round"
            />
          </svg>
          <input
            type="search"
            value={q}
            onChange={(e) => onSearchChange(e.target.value)}
            placeholder="Search…"
            aria-label="Search tasks"
            className="h-9 w-full !pl-9 text-sm"
          />
        </form>

        {/* Phones: filter chips scroll sideways in one row. */}
        <div className="-mx-4 flex min-w-0 basis-full [scrollbar-width:none] items-center gap-2 overflow-x-auto px-4 md:mx-0 md:basis-auto md:overflow-visible md:px-0">
          <FilterChip
            label="Status"
            allLabel={`Any status (${counts.all})`}
            value={params.status}
            options={ISSUE_STATUSES.map((s) => ({
              value: s.value,
              label: s.label,
              hint: String(counts[s.value]),
              icon: <StatusIcon status={s.value} />,
            }))}
            onChange={(status) => go({ status })}
          />
          <FilterChip
            label="Room"
            allLabel="All rooms"
            value={params.roomId}
            options={rooms.map((r) => ({ value: r.id, label: r.name }))}
            onChange={(roomId) => go({ roomId })}
          />
          <FilterChip
            label="Assignee"
            allLabel="Anyone"
            value={params.assigneeId}
            options={[
              ...users.map((u) => ({ value: u.id, label: u.name })),
              ...vendors.map((v) => ({ value: v.id, label: v.name, hint: "contractor" })),
            ]}
            onChange={(assigneeId) => go({ assigneeId })}
          />
          <FilterChip<IssueType>
            label="Kind"
            allLabel="All kinds"
            value={params.type}
            options={ISSUE_TYPES.filter((t) => t.value !== "epic")}
            onChange={(type) => go({ type })}
          />
          <Link
            href={listHref(params, { showDone: !params.showDone })}
            scroll={false}
            aria-pressed={params.showDone}
            className={chipClass(params.showDone)}
          >
            {params.showDone ? "✓ Showing done" : "Show done"}
          </Link>
          {hasActiveFilters(params) && (
            <button
              type="button"
              onClick={clearFilters}
              className="shrink-0 px-1 text-sm text-[var(--muted)] hover:text-[var(--accent)]"
            >
              Clear
            </button>
          )}
        </div>

        <div className="flex w-full items-center gap-2 md:ml-auto md:w-auto">
          <div
            role="group"
            aria-label="View"
            className="grid flex-1 grid-cols-3 overflow-hidden rounded-lg bg-[var(--surface)] text-[13px] ring-1 ring-[var(--border)] ring-inset sm:text-sm md:inline-flex md:flex-none"
          >
            {VIEW_OPTIONS.map((v) => (
              <Link
                key={v.value}
                href={listHref(params, { view: v.value })}
                scroll={false}
                aria-current={params.view === v.value ? "page" : undefined}
                className={`flex h-9 items-center justify-center border-r border-[var(--border)] px-2 whitespace-nowrap last:border-0 sm:px-3 ${
                  params.view === v.value
                    ? "bg-[var(--accent-soft)] font-medium text-[var(--accent)]"
                    : "text-[var(--muted)] hover:text-[var(--ink)]"
                }`}
              >
                {v.label}
              </Link>
            ))}
          </div>
          <Picker<SortKey>
            value={params.sort}
            options={SORT_OPTIONS}
            onChange={(sort) => go({ sort })}
            label="Sort by"
            className={chipClass(false)}
          >
            <span className="hidden text-[var(--muted)] sm:inline">Sort:</span>
            <svg
              viewBox="0 0 16 16"
              aria-hidden="true"
              className="h-4 w-4 text-[var(--muted)] sm:hidden"
            >
              <path
                d="M5 3v10m0 0-2.5-2.5M5 13l2.5-2.5M11 13V3m0 0L8.5 5.5M11 3l2.5 2.5"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.4"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </svg>
            {SORT_OPTIONS.find((o) => o.value === params.sort)?.label}
            <Chevron />
          </Picker>
        </div>
      </div>
    </div>
  );
}
