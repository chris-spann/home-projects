"use client";

// React Flow measures the DOM and uses browser-only APIs, so render it on the client only.
// (`ssr: false` is only allowed from a client component, hence this wrapper.)
import dynamic from "next/dynamic";
import type { DependencyGraphProps } from "./DependencyGraph";

const DependencyGraph = dynamic(() => import("./DependencyGraph"), {
  ssr: false,
  loading: () => (
    <div className="flex h-[calc(100vh-14rem)] min-h-[28rem] items-center justify-center rounded-xl border border-[var(--border)] bg-[var(--surface)] text-sm text-[var(--muted)]">
      Loading graph…
    </div>
  ),
});

export default function GraphClient(props: DependencyGraphProps) {
  return <DependencyGraph {...props} />;
}
