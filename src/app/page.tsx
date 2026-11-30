import { requireUser } from "@/lib/auth/session";
import { getUserSetting, listIssues, listRooms, listUsers } from "@/lib/repo";
import { ISSUE_COLUMNS_SETTING, parseColumnsSetting } from "@/lib/issues-view/columns";
import { issueKey } from "@/lib/types";
import { applyListFilters, sortIssues } from "@/lib/issues-view/filter";
import { todayISO } from "@/lib/issues-view/format";
import { hasActiveFilters, parseListParams } from "@/lib/issues-view/params";
import IssueFilters from "@/components/issues/IssueFilters";
import IssueTable, { type IssueRow } from "@/components/issues/IssueTable";

export const dynamic = "force-dynamic";

export default async function IssuesPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const params = parseListParams(await searchParams);
  // Load everything once: counts, filters and drag-reorder neighbours all need the full list.
  const me = await requireUser();
  const [issues, rooms, users, columnsSetting] = await Promise.all([
    listIssues(),
    listRooms(),
    listUsers(),
    getUserSetting(me.id, ISSUE_COLUMNS_SETTING),
  ]);
  const byId = new Map(issues.map((i) => [i.id, i]));
  const { rows, counts } = applyListFilters(issues, params);

  const tableRows: IssueRow[] = rows.map((issue) => {
    const parent = issue.parentId ? byId.get(issue.parentId) : undefined;
    return {
      issue,
      blockerKeys: issue.openBlockerIds.map((id) => {
        const b = byId.get(id);
        return b ? issueKey(b.key) : "?";
      }),
      parent: parent ? { id: parent.id, title: parent.title, type: parent.type } : null,
    };
  });

  return (
    <div>
      <div className="mb-4 flex items-baseline gap-3">
        <h1 className="text-xl font-semibold">Issues</h1>
        <span className="eyebrow">
          {rows.length} shown · {issues.length} total
        </span>
      </div>
      <IssueFilters params={params} counts={counts} rooms={rooms} users={users} />
      <IssueTable
        rows={tableRows}
        columns={parseColumnsSetting(columnsSetting)}
        rankIds={sortIssues(issues, "rank").map((i) => i.id)}
        sort={params.sort}
        today={todayISO()}
        filtered={issues.length > 0}
        hint={
          hasActiveFilters(params) ? undefined : "Nothing open right now — done issues are hidden."
        }
      />
    </div>
  );
}
