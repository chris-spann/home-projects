import Link from "next/link";
import type { IssueWithMeta } from "@/lib/types";
import { SECTION_COLORS } from "@/lib/ui";
import { childTypeFor } from "@/lib/issues-view/form";
import { AddLink, Card, SectionHeader, typeLabel } from "./bits";
import IssueMiniRow from "./IssueMiniRow";

/** How the list is ordered, with links to switch (projects only). */
export interface ChildOrder {
  current: "due" | "manual";
  dueHref: string;
  manualHref: string;
}

export default function ChildrenSection({
  issue,
  items,
  today,
  order,
}: {
  issue: IssueWithMeta;
  items: IssueWithMeta[];
  today: string;
  order?: ChildOrder;
}) {
  const childType = childTypeFor(issue.type);
  if (!childType) return null; // subtasks have no children

  const done = items.filter((c) => c.status === "done" || c.status === "wont_do").length;
  const pct = items.length ? Math.round((done / items.length) * 100) : 0;
  const title = childType === "task" ? "Tasks" : "Subtasks";

  return (
    <Card>
      <SectionHeader
        title={title}
        color={SECTION_COLORS[1]}
        count={items.length ? `${done}/${items.length}` : undefined}
        action={
          <AddLink href={`/tasks/new?type=${childType}&parent=${issue.id}`}>
            + Add {typeLabel(childType).toLowerCase()}
          </AddLink>
        }
      />
      {items.length > 0 && (
        <div
          className="mb-3 h-1.5 w-full overflow-hidden rounded-full bg-[var(--bg)]"
          role="progressbar"
          aria-valuenow={pct}
          aria-valuemin={0}
          aria-valuemax={100}
          aria-label={`${done} of ${items.length} done`}
        >
          <div className="h-full rounded-full bg-[var(--accent)]" style={{ width: `${pct}%` }} />
        </div>
      )}
      {order && items.length > 1 && <OrderSwitch order={order} />}
      {items.length === 0 ? (
        <p className="text-sm text-[var(--muted)]">No {title.toLowerCase()} yet.</p>
      ) : (
        <ul>
          {items.map((c) => (
            <IssueMiniRow key={c.id} issue={c} today={today} />
          ))}
        </ul>
      )}
    </Card>
  );
}

function OrderSwitch({ order }: { order: ChildOrder }) {
  const option = (value: ChildOrder["current"], href: string, label: string) => {
    const active = order.current === value;
    return (
      <Link
        href={href}
        replace
        scroll={false}
        aria-current={active ? "true" : undefined}
        className={`rounded-md px-2 py-0.5 ${
          active
            ? "bg-[var(--surface)] font-medium text-[var(--ink)] shadow-sm ring-1 ring-[var(--border)] ring-inset"
            : "text-[var(--muted)] hover:text-[var(--accent)]"
        }`}
      >
        {label}
      </Link>
    );
  };
  return (
    <div className="mb-2 flex items-center gap-2 text-xs">
      <span className="text-[var(--muted)]">Order:</span>
      <div className="flex items-center gap-0.5 rounded-lg bg-[var(--bg)] p-0.5">
        {option("due", order.dueHref, "Due date")}
        {option("manual", order.manualHref, "Manual")}
      </div>
    </div>
  );
}
