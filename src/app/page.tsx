import PageHeader from "@/components/PageHeader";
import { listIssues, listRooms } from "@/lib/repo";
import { buildProjectTree } from "@/lib/projects-view/tree";
import { todayIso } from "@/lib/projects-view/format";
import ProjectsView from "@/components/projects/ProjectsView";

export const dynamic = "force-dynamic";

export default async function ProjectsPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  // Each project's tasks by due date unless asked for the manual (drag) order.
  const order = (await searchParams).order === "manual" ? "manual" : "due";
  const [issues, rooms] = await Promise.all([listIssues(), listRooms()]);
  const { groups, summary } = buildProjectTree(issues, rooms, { taskOrder: order });
  const projectCount = groups.filter((g) => g.epic).length;

  return (
    <div>
      <PageHeader
        title="Projects"
        meta={`${projectCount} project${projectCount === 1 ? "" : "s"}`}
        description="Every project with its tasks and subtasks, progress and budget at a glance."
        action={{ href: "/projects/new", label: "+ New project" }}
      />
      <ProjectsView groups={groups} summary={summary} today={todayIso()} order={order} />
    </div>
  );
}
