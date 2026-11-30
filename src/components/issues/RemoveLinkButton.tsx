"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { removeLinkAction } from "@/app/actions/issues";
import { iconButton } from "./bits";

export default function RemoveLinkButton({ linkId, label }: { linkId: string; label: string }) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);

  return (
    <span className="inline-flex items-center gap-1">
      {error && <span className="text-xs text-[var(--danger)]">{error}</span>}
      <button
        type="button"
        disabled={pending}
        title={label}
        aria-label={label}
        className={iconButton}
        onClick={() => {
          setError(null);
          startTransition(async () => {
            const res = await removeLinkAction(linkId);
            if (!res.ok) setError(res.error);
            else router.refresh();
          });
        }}
      >
        ✕
      </button>
    </span>
  );
}
