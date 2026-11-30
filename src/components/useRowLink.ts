"use client";

import { useRouter } from "next/navigation";
import type { MouseEvent } from "react";

const INTERACTIVE =
  "a, button, select, input, textarea, label, summary, [role='button'], [data-no-row-link]";

/**
 * Whole-row click navigation for table/list rows. Clicks on links, buttons, selects etc. inside
 * the row keep their own behaviour, as does selecting text. Cmd/Ctrl/Shift-click and middle-click
 * open a new tab like a normal link would.
 */
export function useRowLink() {
  const router = useRouter();

  function open(href: string, e: MouseEvent) {
    const target = e.target as HTMLElement;
    if (target.closest(INTERACTIVE)) return;
    if (window.getSelection()?.toString()) return;
    if (e.metaKey || e.ctrlKey || e.shiftKey || e.button === 1) {
      window.open(href, "_blank", "noopener");
      return;
    }
    router.push(href);
  }

  return {
    rowProps: (href: string) => ({
      onClick: (e: MouseEvent) => open(href, e),
      onAuxClick: (e: MouseEvent) => {
        if (e.button === 1) open(href, e);
      },
    }),
  };
}
