import { requireUser } from "@/lib/auth/session";
import { getUserSetting, listIssues, listRooms, listUsers, listVendors } from "@/lib/repo";
import { ISSUE_COLUMNS_SETTING, parseColumnsSetting } from "@/lib/issues-view/columns";
import { applyListFilters, sortIssues } from "@/lib/issues-view/filter";
import { todayISO } from "@/lib/issues-view/format";
import { hasActiveFilters, parseListParams } from "@/lib/issues-view/params";
import IssueFilters from "@/components/issues/IssueFilters";
import IssueTable, { type IssueRow } from "@/components/issues/IssueTable";

export const dynamic = "force-dynamic";

export default async function TasksPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const params = parseListParams(await searchParams);
  // Load everything once: counts, filters and drag-reorder neighbours all need the full list.
  const me = await requireUser();
  const [issues, rooms, users, vendors, columnsSetting] = await Promise.all([
    listIssues(),
    listRooms(),
    listUsers(),
    listVendors(),
    getUserSetting(me.id, ISSUE_COLUMNS_SETTING),
  ]);
  // Lookups (parent names, blockers) use everything; the list itself is tasks and subtasks
  // only, since projects have their own page.
  const byId = new Map(issues.map((i) => [i.id, i]));
  const tasks = issues.filter((i) => i.type !== "epic");
  const { rows, counts } = applyListFilters(tasks, params);

  const tableRows: IssueRow[] = rows.map((issue) => {
    const parent = issue.parentId ? byId.get(issue.parentId) : undefined;
    return {
      issue,
      blockers: issue.openBlockerIds.map((id) => byId.get(id)?.title ?? "another task"),
      parent: parent ? { id: parent.id, title: parent.title, type: parent.type } : null,
    };
  });

  return (
    <div>
      <div className="mb-4 flex items-baseline gap-3">
        <h1 className="text-xl font-semibold">Tasks</h1>
        <span className="eyebrow">
          {rows.length} shown · {tasks.length} total
        </span>
      </div>
      <IssueFilters params={params} counts={counts} rooms={rooms} users={users} vendors={vendors} />
      <IssueTable
        rows={tableRows}
        columns={parseColumnsSetting(columnsSetting)}
        rankIds={sortIssues(tasks, "rank").map((i) => i.id)}
        sort={params.sort}
        today={todayISO()}
        filtered={tasks.length > 0}
        hint={
          hasActiveFilters(params) ? undefined : "Nothing open right now — done tasks are hidden."
        }
      />
    </div>
  );
}
