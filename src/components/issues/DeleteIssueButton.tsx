"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { deleteIssueAction } from "@/app/actions/issues";
import { useConfirm } from "@/components/useConfirm";

export default function DeleteIssueButton({
  issueId,
  label,
  childCount,
}: {
  issueId: string;
  /** e.g. `HP-4 "Paint hallway"` */
  label: string;
  childCount: number;
}) {
  const router = useRouter();
  const { confirm, dialog } = useConfirm();
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);

  async function remove() {
    const children =
      childCount > 0
        ? ` Its ${childCount} child issue${childCount === 1 ? "" : "s"} (and their subtasks, quotes and attachments) will be deleted too.`
        : " Its quotes and attachments will be deleted too.";
    if (!(await confirm(`Delete ${label}?${children} This can't be undone.`))) return;
    setError(null);
    startTransition(async () => {
      const res = await deleteIssueAction(issueId);
      if (!res.ok) {
        setError(res.error);
        return;
      }
      router.push("/");
      router.refresh();
    });
  }

  return (
    <>
      {dialog}
      <button
        type="button"
        onClick={remove}
        disabled={pending}
        className="text-sm text-[var(--danger)] hover:underline disabled:opacity-50"
      >
        {pending ? "Deleting…" : "Delete"}
      </button>
      {error && <span className="text-sm text-[var(--danger)]">{error}</span>}
    </>
  );
}
