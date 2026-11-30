import Link from "next/link";
import { issueKey, type IssueWithMeta } from "@/lib/types";
import {
  BlockedBadge,
  IssueKey,
  PriorityGlyph,
  OnHoldBadge,
  priorityLabel,
  secondaryButton,
  typeLabel,
} from "./bits";
import DeleteIssueButton from "./DeleteIssueButton";
import IssueStatusSelect from "./IssueStatusSelect";

export default function IssueHeader({
  issue,
  ancestors,
  blockerKeys,
  editing,
}: {
  issue: IssueWithMeta;
  /** Root epic down to the direct parent. */
  ancestors: IssueWithMeta[];
  blockerKeys: string[];
  editing: boolean;
}) {
  return (
    <header className="mb-6">
      <nav
        aria-label="Breadcrumb"
        className="mb-2 flex flex-wrap items-center gap-1.5 text-xs text-[var(--muted)]"
      >
        <Link href="/" className="hover:text-[var(--accent)]">
          Issues
        </Link>
        {ancestors.map((a) => (
          <span key={a.id} className="flex items-center gap-1.5">
            <span aria-hidden="true">/</span>
            <Link href={`/issues/${a.id}`} className="hover:text-[var(--accent)]">
              <span className="font-mono">{issueKey(a.key)}</span> {a.title}
            </Link>
          </span>
        ))}
        <span aria-hidden="true">/</span>
        <span className="font-mono">{issueKey(issue.key)}</span>
      </nav>

      <div className="flex flex-wrap items-start gap-x-4 gap-y-2">
        <div className="min-w-0 flex-1">
          <div className="eyebrow mb-1 flex items-center gap-2">
            <IssueKey type={issue.type} issueKeyNum={issue.key} />
            <span>{typeLabel(issue.type)}</span>
          </div>
          <h1 className="text-2xl font-semibold tracking-tight">{issue.title}</h1>
          <div className="mt-2 flex flex-wrap items-center gap-2">
            <IssueStatusSelect issueId={issue.id} status={issue.status} />
            <span className="inline-flex items-center gap-1 text-xs text-[var(--muted)]">
              <PriorityGlyph priority={issue.priority} /> {priorityLabel(issue.priority)}
            </span>
            <BlockedBadge blockerKeys={blockerKeys} />
            {issue.onHold && <OnHoldBadge reason={issue.onHoldReason} />}
            {issue.recurrenceDays != null && (
              <span
                className="rounded-full bg-[var(--accent-soft)] px-2 py-0.5 text-[11px] font-medium text-[var(--accent)]"
                title={`Repeats every ${issue.recurrenceDays} days from ${
                  issue.recurrenceAnchor === "due" ? "the due date" : "completion"
                }`}
              >
                ↻ every {issue.recurrenceDays}d
              </span>
            )}
          </div>
        </div>
        <div className="flex items-center gap-3">
          {editing ? (
            <Link href={`/issues/${issue.id}`} className={secondaryButton}>
              Done editing
            </Link>
          ) : (
            <Link href={`/issues/${issue.id}?edit=1`} className={secondaryButton}>
              ✎ Edit
            </Link>
          )}
          <DeleteIssueButton
            issueId={issue.id}
            label={`${issueKey(issue.key)} “${issue.title}”`}
            childCount={issue.childCount}
          />
        </div>
      </div>
    </header>
  );
}
