"use client";

import { StatusPicker } from "@/components/issues/IssueStatusSelect";
import type { IssueStatus } from "@/lib/types";

/** Projects-view status control (same picker as everywhere else). */
export default function StatusSelect({
  value,
  onChange,
  disabled,
  label,
}: {
  value: IssueStatus;
  onChange: (status: IssueStatus) => void;
  disabled?: boolean;
  /** Accessible name, e.g. "Status of Paint hallway". */
  label: string;
}) {
  return <StatusPicker status={value} onChange={onChange} disabled={disabled} label={label} />;
}
