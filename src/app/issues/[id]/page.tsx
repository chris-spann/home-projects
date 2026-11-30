import { notFound } from "next/navigation";
import { getIssueDetail, listIssues, listRooms, listUsers, listVendors } from "@/lib/repo";
import { issueKey } from "@/lib/types";
import { todayISO } from "@/lib/issues-view/format";
import type { NameLookup } from "@/lib/issues-view/activity";
import AttachmentsPanel from "@/components/attachments/AttachmentsPanel";
import ActivityTimeline from "@/components/issues/ActivityTimeline";
import BudgetSection from "@/components/issues/BudgetSection";
import ChildrenSection from "@/components/issues/ChildrenSection";
import IssueFieldsPanel from "@/components/issues/IssueFieldsPanel";
import IssueForm from "@/components/issues/IssueForm";
import IssueHeader from "@/components/issues/IssueHeader";
import { DependenciesSection, RelatedSection } from "@/components/issues/LinksSections";
import QuotesSection from "@/components/issues/QuotesSection";
import { Card, SectionHeader } from "@/components/issues/bits";
import { SECTION_COLORS } from "@/lib/ui";

export const dynamic = "force-dynamic";

export default async function IssueDetailPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const { id } = await params;
  const sp = await searchParams;
  const detail = await getIssueDetail(id);
  if (!detail) notFound();

  const [issues, rooms, vendors, users] = await Promise.all([
    listIssues(),
    listRooms(),
    listVendors(),
    listUsers(),
  ]);
  const { issue } = detail;
  const today = todayISO();
  const editing = sp.edit === "1";

  const keyOf = new Map(issues.map((i) => [i.id, issueKey(i.key)]));
  const blockerKeys = issue.openBlockerIds.map((b) => keyOf.get(b) ?? "?");

  if (editing) {
    return (
      <div>
        <IssueHeader issue={issue} ancestors={detail.ancestors} blockerKeys={blockerKeys} editing />
        <IssueForm
          issue={issue}
          parents={issues.map(({ id, key, type, title }) => ({ id, key, type, title }))}
          rooms={rooms}
          vendors={vendors}
          users={users}
        />
      </div>
    );
  }

  const names: NameLookup = Object.fromEntries([
    ...users.map((u) => [u.id, u.name]),
    ...rooms.map((r) => [r.id, r.name]),
    ...vendors.map((v) => [v.id, v.name]),
    ...issues.map((i) => [i.id, `${issueKey(i.key)} ${i.title}`]),
  ]);
  const candidates = issues.map(({ id, key, type, title, description, status }) => ({
    id,
    key,
    type,
    title,
    description,
    status,
  }));

  return (
    <div>
      <IssueHeader
        issue={issue}
        ancestors={detail.ancestors}
        blockerKeys={blockerKeys}
        editing={false}
      />
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,1fr)_320px]">
        <div className="space-y-6">
          <Card>
            <SectionHeader title="Description" color={SECTION_COLORS[3]} />
            {issue.description ? (
              <p className="text-sm leading-relaxed whitespace-pre-wrap">{issue.description}</p>
            ) : (
              <p className="text-sm text-[var(--muted)]">No description.</p>
            )}
          </Card>
          <ChildrenSection issue={issue} items={detail.children} today={today} />
          <DependenciesSection detail={detail} candidates={candidates} today={today} />
          <RelatedSection detail={detail} today={today} />
          <BudgetSection issue={issue} />
          <QuotesSection issueId={issue.id} quotes={detail.quotes} vendors={vendors} />
          <Card>
            <SectionHeader
              title="Attachments"
              color={SECTION_COLORS[1]}
              count={detail.attachments.length}
            />
            <AttachmentsPanel issueId={issue.id} attachments={detail.attachments} />
          </Card>
          <ActivityTimeline entries={detail.activity} names={names} />
        </div>
        <aside className="lg:sticky lg:top-6 lg:self-start">
          <IssueFieldsPanel issue={issue} parent={detail.parent} today={today} />
        </aside>
      </div>
    </div>
  );
}
