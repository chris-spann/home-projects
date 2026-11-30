"use client";

import { useEffect, useRef, useState } from "react";
import { useIssueEditor } from "./IssueEditor";

const TICKS = [0, 25, 50, 75, 100];

/** "How far along is it?" — a 0–100 slider that saves as you let go. */
export default function ProgressSlider() {
  const { issue, save } = useIssueEditor();
  const [value, setValue] = useState(issue.progressPct);
  const [dragging, setDragging] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Follow server/optimistic changes (e.g. status set to Done) unless the user is mid-drag.
  const [lastSeen, setLastSeen] = useState(issue.progressPct);
  if (!dragging && issue.progressPct !== lastSeen) {
    setLastSeen(issue.progressPct);
    setValue(issue.progressPct);
  }
  useEffect(() => () => void (timer.current && clearTimeout(timer.current)), []);

  if (issue.progressFromChildren) {
    const kids = issue.type === "epic" ? "tasks" : "subtasks";
    return (
      <Shell pct={issue.progressPct} caption={`Average of ${issue.childCount} ${kids}`}>
        <div className="mt-3 h-2 overflow-hidden rounded-full bg-[#ebe8e2]">
          <div
            className="h-full rounded-full bg-[var(--accent)] transition-[width]"
            style={{ width: `${issue.progressPct}%` }}
          />
        </div>
      </Shell>
    );
  }

  function commit(next: number) {
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => {
      if (next !== issue.progressPct) save({ progress: next });
    }, 350);
  }

  function set(next: number) {
    setValue(next);
    commit(next);
  }

  const done = issue.status === "done";
  return (
    <Shell
      pct={value}
      caption={done ? "Done" : value === 0 ? "Not started — drag to update" : "Drag to update"}
      action={
        value === 100 && !done ? (
          <button
            type="button"
            onClick={() => save({ status: "done" })}
            className="rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white shadow-sm hover:bg-emerald-700"
          >
            ✓ Mark done
          </button>
        ) : null
      }
    >
      <input
        type="range"
        min={0}
        max={100}
        step={5}
        value={value}
        aria-label="Progress"
        aria-valuetext={`${value}%`}
        onPointerDown={() => setDragging(true)}
        onPointerUp={() => setDragging(false)}
        onBlur={() => setDragging(false)}
        onChange={(e) => set(Number(e.target.value))}
        className="progress-range mt-2"
        style={
          {
            "--pct": `${value}%`,
            "--fill": value === 100 ? "#059669" : "var(--accent)",
          } as React.CSSProperties
        }
      />
      <div className="mt-0.5 flex justify-between px-0.5">
        {TICKS.map((t) => (
          <button
            key={t}
            type="button"
            onClick={() => set(t)}
            className={`rounded px-1 text-[11px] tabular-nums hover:text-[var(--accent)] ${
              t === value ? "font-semibold text-[var(--ink)]" : "text-[var(--muted)]"
            }`}
          >
            {t}%
          </button>
        ))}
      </div>
    </Shell>
  );
}

function Shell({
  pct,
  caption,
  action,
  children,
}: {
  pct: number;
  caption: string;
  action?: React.ReactNode;
  children: React.ReactNode;
}) {
  return (
    <section className="rounded-xl border border-[var(--border)] bg-[var(--surface)] px-5 pt-4 pb-3">
      <div className="flex items-center gap-3">
        <div className="min-w-0 flex-1">
          <h2 className="text-sm font-semibold tracking-tight">Progress</h2>
          <p className="text-xs text-[var(--muted)]">{caption}</p>
        </div>
        {action}
        <div className="text-3xl font-semibold tracking-tight tabular-nums">
          {pct}
          <span className="text-lg text-[var(--muted)]">%</span>
        </div>
      </div>
      {children}
    </section>
  );
}
