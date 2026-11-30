"use client";

import { useSyncExternalStore } from "react";
import { formatTimestamp } from "@/lib/issues-view/format";

const noopSubscribe = () => () => {};

/**
 * Timestamp in the viewer's timezone. Server render (and the hydration pass) use UTC so they
 * match whatever zone the server runs in; React then re-renders with the browser's local time.
 */
export default function LocalTime({ iso, className }: { iso: string; className?: string }) {
  const text = useSyncExternalStore(
    noopSubscribe,
    () => formatTimestamp(iso),
    () => formatTimestamp(iso, { utc: true }),
  );
  return (
    <time dateTime={iso} className={className}>
      {text}
    </time>
  );
}
