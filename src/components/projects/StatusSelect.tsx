"use client";

import { ISSUE_STATUSES, type IssueStatus } from "@/lib/types";
import { STATUS_COLOR } from "@/lib/ui";

/** Status pill that doubles as an inline <select>, as in house-hunt's home table. */
export default function StatusSelect({
  value,
  onChange,
  disabled,
  label,
}: {
  value: IssueStatus;
  onChange: (status: IssueStatus) => void;
  disabled?: boolean;
  /** Accessible name, e.g. "Status of HP-12". */
  label: string;
}) {
  return (
    <select
      value={value}
      disabled={disabled}
      aria-label={label}
      onChange={(e) => onChange(e.target.value as IssueStatus)}
      className={`rounded-full border-0 !px-2 !py-1 !text-xs font-medium disabled:opacity-60 ${STATUS_COLOR[value]}`}
    >
      {ISSUE_STATUSES.map((s) => (
        <option key={s.value} value={s.value}>
          {s.label}
        </option>
      ))}
    </select>
  );
}
