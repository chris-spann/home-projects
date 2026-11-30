import type { Metadata } from "next";
import Link from "next/link";
import GraphClient from "@/components/graph/GraphClient";
import { requireUser } from "@/lib/auth/session";
import { getGraph } from "@/lib/repo";

export const dynamic = "force-dynamic";

export const metadata: Metadata = { title: "Dependency map · Home Projects" };

export default async function GraphPage({
  searchParams,
}: {
  searchParams: Promise<{ project?: string | string[] }>;
}) {
  await requireUser();
  const [{ issues, links }, params] = await Promise.all([getGraph(), searchParams]);
  const project = typeof params.project === "string" ? params.project : null;
  const initialEpicId = issues.some((i) => i.id === project && i.type === "epic") ? project : null;

  const hasBlocks = links.some((l) => l.type === "blocks");
  const hasWork = issues.some((i) => i.type !== "epic");

  return (
    <div>
      <div className="mb-4">
        <nav aria-label="Breadcrumb" className="mb-1 text-xs text-[var(--muted)]">
          <Link href="/projects" className="hover:text-[var(--accent)]">
            Projects
          </Link>{" "}
          / Dependency map
        </nav>
        <h1 className="text-xl font-semibold">Dependency map</h1>
        <p className="mt-1 text-sm text-[var(--muted)]">
          What blocks what. Arrows point from a task to the work it holds up.
        </p>
      </div>

      {!hasBlocks && (
        <div className="mb-4 rounded-xl border border-[var(--border)] bg-[var(--surface)] p-5">
          <p className="eyebrow">No dependencies yet</p>
          <p className="mt-2 text-sm">
            A dependency says one task has to be finished before another can start — say, &ldquo;Fix
            the leak&rdquo; blocks &ldquo;Repaint the ceiling&rdquo;.
          </p>
          <ul className="mt-2 list-disc space-y-1 pl-5 text-sm text-[var(--muted)]">
            <li>
              Open a task and add a <strong className="text-[var(--ink)]">Blocks</strong> or{" "}
              <strong className="text-[var(--ink)]">Blocked by</strong> link, or
            </li>
            <li>drag from the dot on the right of a card below onto another card.</li>
          </ul>
          {!hasWork && (
            <p className="mt-3 text-sm">
              <Link href="/issues/new" className="text-[var(--accent)] underline">
                Create your first task
              </Link>{" "}
              to get started.
            </p>
          )}
        </div>
      )}

      {hasWork && (
        <GraphClient
          issues={issues}
          links={links}
          initialEpicId={initialEpicId}
          initialShowUnlinked={!hasBlocks}
        />
      )}
    </div>
  );
}
