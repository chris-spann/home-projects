"use client";

import { useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ISSUE_STATUSES, ISSUE_TYPES, type IssueType, type Room, type User } from "@/lib/types";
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

const pillClass = (active: boolean) =>
  `rounded-full border px-3 py-1.5 text-xs transition-colors ${
    active
      ? "border-[var(--accent)] bg-[var(--accent)] text-white"
      : "border-[var(--border)] bg-[var(--surface)] text-[var(--muted)] hover:border-[var(--accent)]"
  }`;

function FilterPill({
  href,
  active,
  children,
}: {
  href: string;
  active: boolean;
  children: React.ReactNode;
}) {
  return (
    <Link
      href={href}
      scroll={false}
      aria-current={active ? "page" : undefined}
      className={pillClass(active)}
    >
      {children}
    </Link>
  );
}

const inlineLabel = "!text-xs !font-medium !normal-case text-[var(--muted)]";

export default function IssueFilters({
  params,
  counts,
  rooms,
  users,
}: {
  params: ListParams;
  counts: StatusCounts;
  rooms: Room[];
  users: User[];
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
        {/* Phones: status pills scroll sideways in one row instead of wrapping. */}
        <div className="-mx-4 flex min-w-0 basis-full [scrollbar-width:none] gap-2 overflow-x-auto px-4 whitespace-nowrap md:mx-0 md:basis-auto md:flex-wrap md:overflow-visible md:px-0">
          <FilterPill href={listHref(params, { status: null })} active={params.status === null}>
            All ({counts.all})
          </FilterPill>
          {ISSUE_STATUSES.map((s) => (
            <FilterPill
              key={s.value}
              href={listHref(params, { status: params.status === s.value ? null : s.value })}
              active={params.status === s.value}
            >
              {s.label} ({counts[s.value]})
            </FilterPill>
          ))}
          <FilterPill
            href={listHref(params, { showDone: !params.showDone })}
            active={params.showDone}
          >
            {params.showDone ? "✓ " : ""}Show done
          </FilterPill>
        </div>

        <div
          role="group"
          aria-label="View"
          className="order-first grid w-full grid-cols-3 overflow-hidden rounded-lg border border-[var(--border)] bg-[var(--surface)] text-xs md:order-none md:ml-auto md:inline-flex md:w-auto"
        >
          {VIEW_OPTIONS.map((v) => (
            <Link
              key={v.value}
              href={listHref(params, { view: v.value })}
              scroll={false}
              aria-current={params.view === v.value ? "page" : undefined}
              className={`border-r border-[var(--border)] px-3 py-2 text-center last:border-0 md:py-1.5 ${
                params.view === v.value
                  ? "bg-[var(--accent-soft)] font-medium text-[var(--accent)]"
                  : "text-[var(--muted)] hover:text-[var(--ink)]"
              }`}
            >
              {v.label}
            </Link>
          ))}
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <form
          className="w-full sm:w-auto"
          role="search"
          onSubmit={(e) => {
            e.preventDefault();
            if (timer.current) clearTimeout(timer.current);
            go({ q });
          }}
        >
          <input
            type="search"
            value={q}
            onChange={(e) => onSearchChange(e.target.value)}
            placeholder="Search title or HP-12…"
            aria-label="Search issues"
            className="w-full text-sm sm:w-56"
          />
        </form>
        <select
          aria-label="Room"
          value={params.roomId ?? ""}
          onChange={(e) => go({ roomId: e.target.value || null })}
          className="text-sm"
        >
          <option value="">All rooms</option>
          {rooms.map((r) => (
            <option key={r.id} value={r.id}>
              {r.name}
            </option>
          ))}
        </select>
        <select
          aria-label="Assignee"
          value={params.assigneeId ?? ""}
          onChange={(e) => go({ assigneeId: e.target.value || null })}
          className="text-sm"
        >
          <option value="">Anyone</option>
          {users.map((u) => (
            <option key={u.id} value={u.id}>
              {u.name}
            </option>
          ))}
        </select>
        <select
          aria-label="Type"
          value={params.type ?? ""}
          onChange={(e) => go({ type: (e.target.value || null) as IssueType | null })}
          className="text-sm"
        >
          <option value="">All types</option>
          {ISSUE_TYPES.map((t) => (
            <option key={t.value} value={t.value}>
              {t.label}
            </option>
          ))}
        </select>
        {hasActiveFilters(params) && (
          <button
            type="button"
            onClick={clearFilters}
            className="text-xs text-[var(--muted)] underline hover:text-[var(--accent)]"
          >
            Clear filters
          </button>
        )}

        <div className="ml-auto flex items-center gap-2">
          <label htmlFor="issue-sort" className={inlineLabel}>
            Sort by
          </label>
          <select
            id="issue-sort"
            value={params.sort}
            onChange={(e) => go({ sort: e.target.value as SortKey })}
            className="text-sm"
          >
            {SORT_OPTIONS.map((s) => (
              <option key={s.value} value={s.value}>
                {s.label}
              </option>
            ))}
          </select>
        </div>
      </div>
    </div>
  );
}
