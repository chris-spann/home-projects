// Compact issue row for the detail page's children / dependency / related lists.
// Hook-free so both server and client sections can render it.
import Link from "next/link";
import ClickableLi from "@/components/ClickableLi";
import type { IssueWithMeta } from "@/lib/types";
import { BLOCKED_BADGE } from "@/lib/ui";
import { isClosed } from "@/lib/issues-view/filter";
import { formatDate, isOverdue } from "@/lib/issues-view/format";
import { OnHoldBadge, PriorityGlyph, ProgressBar } from "./bits";
import IssueStatusSelect from "./IssueStatusSelect";
import { itemHref } from "@/lib/routes";

export default function IssueMiniRow({
  issue,
  today,
  trailing,
}: {
  issue: IssueWithMeta;
  today: string;
  trailing?: React.ReactNode;
}) {
  const closed = isClosed(issue.status);
  return (
    <ClickableLi
      href={itemHref(issue)}
      className={`-mx-2 flex flex-wrap items-center gap-x-3 gap-y-1 rounded-lg border-b border-[var(--border)] px-2 py-2 text-sm last:border-0 hover:bg-[var(--accent-soft)]/40 ${
        closed ? "text-[var(--muted)] opacity-60" : ""
      }`}
    >
      <Link
        href={itemHref(issue)}
        className={`min-w-0 flex-1 basis-48 font-medium underline-offset-2 hover:text-[var(--accent)] hover:underline sm:basis-auto sm:truncate ${closed ? "line-through" : ""}`}
      >
        {issue.title}
      </Link>
      {issue.blocked && (
        <span className={`rounded-full px-1.5 py-0.5 text-[10px] font-medium ${BLOCKED_BADGE}`}>
          Blocked
        </span>
      )}
      {issue.onHold && <OnHoldBadge reason={issue.onHoldReason} />}
      {!closed && issue.progressPct > 0 && (
        <ProgressBar pct={issue.progressPct} className="hidden w-24 sm:inline-flex" />
      )}
      <PriorityGlyph priority={issue.priority} />
      <span className="hidden w-20 truncate text-xs text-[var(--muted)] sm:inline">
        {issue.assigneeName ?? "—"}
      </span>
      <span
        className={`hidden w-20 text-xs whitespace-nowrap sm:inline ${
          isOverdue(issue, today) ? "font-medium text-[var(--danger)]" : "text-[var(--muted)]"
        }`}
      >
        {formatDate(issue.dueDate, today)}
      </span>
      <IssueStatusSelect
        issueId={issue.id}
        status={issue.status}
        label={`Status of ${issue.title}`}
      />
      {trailing}
    </ClickableLi>
  );
}
