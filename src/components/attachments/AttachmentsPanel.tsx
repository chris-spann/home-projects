"use client";
// CONTRACT: embedded by the issue detail page. Implementation owned by the infra/uploads work.
import type { Attachment } from "@/lib/types";

export default function AttachmentsPanel({
  issueId,
  attachments,
}: {
  issueId: string;
  attachments: Attachment[];
}) {
  void issueId;
  return (
    <p className="text-sm text-[var(--muted)]">
      {attachments.length} attachment{attachments.length === 1 ? "" : "s"} (uploads coming soon)
    </p>
  );
}
