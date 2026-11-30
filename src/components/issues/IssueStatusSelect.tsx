"use client";

import { useOptimistic, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { updateIssueAction } from "@/app/actions/issues";
import { ISSUE_STATUSES, type IssueStatus } from "@/lib/types";
import { STATUS_COLOR } from "@/lib/ui";

/** House-hunt style in-place status pill: a <select> that saves on change. */
export default function IssueStatusSelect({
  issueId,
  status,
  label = "Status",
}: {
  issueId: string;
  status: IssueStatus;
  label?: string;
}) {
  const router = useRouter();
  const [optimistic, setOptimistic] = useOptimistic(status);
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);

  function change(next: IssueStatus) {
    setError(null);
    startTransition(async () => {
      setOptimistic(next);
      const res = await updateIssueAction(issueId, { status: next });
      if (!res.ok) setError(res.error);
      else router.refresh();
    });
  }

  return (
    <span className="inline-flex flex-col items-start">
      <select
        aria-label={label}
        value={optimistic}
        disabled={pending}
        onChange={(e) => change(e.target.value as IssueStatus)}
        className={`rounded-full border-0 !px-2 !py-1 !text-xs font-medium ${STATUS_COLOR[optimistic]}`}
      >
        {ISSUE_STATUSES.map((s) => (
          <option key={s.value} value={s.value}>
            {s.label}
          </option>
        ))}
      </select>
      {error && (
        <span role="alert" className="mt-0.5 max-w-48 text-xs text-[var(--danger)]">
          {error}
        </span>
      )}
    </span>
  );
}
