import Link from "next/link";
import { listIssues, listRooms } from "@/lib/repo";
import { buildProjectTree } from "@/lib/projects-view/tree";
import { todayIso } from "@/lib/projects-view/format";
import ProjectsView from "@/components/projects/ProjectsView";

export const dynamic = "force-dynamic";

export default async function ProjectsPage() {
  const [issues, rooms] = await Promise.all([listIssues(), listRooms()]);
  const { groups, summary } = buildProjectTree(issues, rooms);

  return (
    <div>
      <div className="mb-6 flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="mb-1 text-xl font-semibold">Projects</h1>
          <p className="text-sm text-[var(--muted)]">
            Every project with its tasks and subtasks, progress and budget at a glance.
          </p>
        </div>
        <Link
          href="/issues/new?type=epic"
          className="rounded-lg bg-[var(--accent)] px-4 py-2 text-sm text-white hover:opacity-90"
        >
          + New project
        </Link>
      </div>
      <ProjectsView groups={groups} summary={summary} today={todayIso()} />
    </div>
  );
}
