import type { IssueWithMeta } from "@/lib/types";
import { SECTION_COLORS } from "@/lib/ui";
import { childTypeFor } from "@/lib/issues-view/form";
import { AddLink, Card, SectionHeader, typeLabel } from "./bits";
import IssueMiniRow from "./IssueMiniRow";
import OrderSwitch, { type ChildOrder } from "./OrderSwitch";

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
      {order && items.length > 1 && <OrderSwitch order={order} className="mb-2" />}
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
