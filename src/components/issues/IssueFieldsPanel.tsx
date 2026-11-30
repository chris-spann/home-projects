import Link from "next/link";
import type { IssueWithMeta } from "@/lib/types";
import { formatCents } from "@/lib/ui";
import { formatDate, isOverdue } from "@/lib/issues-view/format";
import { Card, priorityLabel, typeLabel } from "./bits";
import LocalTime from "./LocalTime";

function Row({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="flex items-baseline justify-between gap-3 border-b border-[var(--border)] py-2 last:border-0">
      <dt className="eyebrow">{label}</dt>
      <dd className="text-right text-sm">{children}</dd>
    </div>
  );
}

export default function IssueFieldsPanel({
  issue,
  parent,
  today,
}: {
  issue: IssueWithMeta;
  parent: IssueWithMeta | null;
  today: string;
}) {
  const overdue = isOverdue(issue, today);
  return (
    <Card>
      <dl>
        <Row label="Type">{typeLabel(issue.type)}</Row>
        <Row label="Parent">
          {parent ? (
            <Link href={`/issues/${parent.id}`} className="hover:text-[var(--accent)]">
              {parent.title}
            </Link>
          ) : (
            "—"
          )}
        </Row>
        <Row label="Priority">{priorityLabel(issue.priority)}</Row>
        <Row label="Assignee">{issue.assigneeName ?? "—"}</Row>
        <Row label="Room">{issue.roomName ?? "—"}</Row>
        <Row label="Contractor">
          {issue.vendorId && issue.vendorName ? (
            <Link href={`/vendors/${issue.vendorId}`} className="hover:text-[var(--accent)]">
              {issue.vendorName}
            </Link>
          ) : (
            "—"
          )}
        </Row>
        <Row label="Start">{formatDate(issue.startDate, today)}</Row>
        <Row label="Due">
          <span className={overdue ? "font-medium text-[var(--danger)]" : undefined}>
            {formatDate(issue.dueDate, today)}
            {overdue && " · overdue"}
          </span>
        </Row>
        <Row label="Duration">
          {issue.estDurationDays != null
            ? `${issue.estDurationDays} day${issue.estDurationDays === 1 ? "" : "s"}`
            : "—"}
        </Row>
        <Row label="Estimate">{formatCents(issue.estCostCents)}</Row>
        <Row label="Actual">{formatCents(issue.actualCostCents)}</Row>
        <Row label="Repeats">
          {issue.recurrenceDays != null
            ? `Every ${issue.recurrenceDays} days (from ${
                issue.recurrenceAnchor === "due" ? "due date" : "completion"
              })`
            : "—"}
        </Row>
        {issue.onHold && <Row label="On hold">{issue.onHoldReason ?? "Yes"}</Row>}
        {issue.completedAt && (
          <Row label="Completed">
            <LocalTime iso={issue.completedAt} />
          </Row>
        )}
        <Row label="Created">
          <LocalTime iso={issue.createdAt} />
        </Row>
        <Row label="Updated">
          <LocalTime iso={issue.updatedAt} />
        </Row>
      </dl>
    </Card>
  );
}
