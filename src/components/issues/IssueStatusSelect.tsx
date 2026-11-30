"use client";

import { useOptimistic, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { updateIssueAction } from "@/app/actions/issues";
import Picker, { Chevron } from "@/components/ui/Picker";
import StatusIcon from "@/components/ui/StatusIcon";
import { ISSUE_STATUSES, type IssueStatus } from "@/lib/types";
import { STATUS_SOFT, STATUS_SOLID } from "@/lib/ui";

const OPTIONS = ISSUE_STATUSES.map((s) => ({
  value: s.value,
  label: s.label,
  icon: <StatusIcon status={s.value} />,
}));

const LABEL = Object.fromEntries(ISSUE_STATUSES.map((s) => [s.value, s.label])) as Record<
  IssueStatus,
  string
>;

const SIZE = {
  sm: "h-7 gap-1.5 rounded-md px-2 text-xs font-medium",
  lg: "h-10 gap-2 rounded-lg px-3.5 text-sm font-semibold shadow-sm",
};

/** The status control used everywhere: icon + label, opens the status picker. */
export function StatusPicker({
  status,
  onChange,
  size = "sm",
  label = "Status",
  disabled,
}: {
  status: IssueStatus;
  onChange: (next: IssueStatus) => void;
  size?: "sm" | "lg";
  label?: string;
  disabled?: boolean;
}) {
  return (
    <Picker
      value={status}
      options={OPTIONS}
      onChange={onChange}
      label={label}
      disabled={disabled}
      className={`inline-flex shrink-0 items-center whitespace-nowrap ring-1 transition ring-inset disabled:opacity-60 ${SIZE[size]} ${
        size === "lg"
          ? `${STATUS_SOLID[status]} hover:brightness-95`
          : `${STATUS_SOFT[status]} hover:brightness-[0.97]`
      }`}
    >
      <StatusIcon status={status} size={size === "lg" ? 16 : 13} inverse={size === "lg"} />
      {LABEL[status]}
      <Chevron />
    </Picker>
  );
}

/** Self-saving status picker for list rows. */
export default function IssueStatusSelect({
  issueId,
  status,
  label = "Status",
  size = "sm",
}: {
  issueId: string;
  status: IssueStatus;
  label?: string;
  size?: "sm" | "lg";
}) {
  const router = useRouter();
  const [optimistic, setOptimistic] = useOptimistic(status);
  const [, startTransition] = useTransition();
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
    <span className="inline-flex flex-col items-start" data-no-row-link>
      <StatusPicker status={optimistic} onChange={change} size={size} label={label} />
      {error && (
        <span role="alert" className="mt-0.5 max-w-48 text-xs text-[var(--danger)]">
          {error}
        </span>
      )}
    </span>
  );
}
