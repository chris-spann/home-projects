import Link from "next/link";
import { notFound } from "next/navigation";
import { requireUser } from "@/lib/auth/session";
import { getIssueDetail, listIssues, listRooms, listUsers, listVendors } from "@/lib/repo";
import { todayISO } from "@/lib/issues-view/format";
import type { NameLookup } from "@/lib/issues-view/activity";
import AttachmentsPanel from "@/components/attachments/AttachmentsPanel";
import ActivityTimeline from "@/components/issues/ActivityTimeline";
import BudgetSection from "@/components/issues/BudgetSection";
import ChildrenSection from "@/components/issues/ChildrenSection";
import IssueForm from "@/components/issues/IssueForm";
import IssueHeader from "@/components/issues/IssueHeader";
import {
  DependenciesSection,
  RelatedSection,
  dependencyMapHref,
} from "@/components/issues/LinksSections";
import NotesSection from "@/components/issues/NotesSection";
import QuotesSection from "@/components/issues/QuotesSection";
import { Card, SectionHeader, secondaryButton, typeLabel } from "@/components/issues/bits";
import DetailsPanel from "@/components/issues/editor/DetailsPanel";
import IssueEditor from "@/components/issues/editor/IssueEditor";
import ProgressSlider from "@/components/issues/editor/ProgressSlider";
import { DescriptionField } from "@/components/issues/editor/fields";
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
  const [me, detail] = await Promise.all([requireUser(), getIssueDetail(id)]);
  if (!detail) notFound();

  const [issues, rooms, vendors, users] = await Promise.all([
    listIssues(),
    listRooms(),
    listVendors(),
    listUsers(),
  ]);
  const { issue } = detail;
  const today = todayISO();
  const parents = issues.map(({ id, type, title }) => ({ id, type, title }));

  // The full form, for anyone who'd rather edit everything at once.
  if (sp.edit === "1") {
    return (
      <div className="mx-auto max-w-3xl">
        <div className="mb-6 flex items-center gap-3">
          <div className="min-w-0 flex-1">
            <p className="text-sm text-[var(--muted)]">
              Editing {typeLabel(issue.type).toLowerCase()}
            </p>
            <h1 className="truncate text-2xl font-semibold tracking-tight">{issue.title}</h1>
          </div>
          <Link href={`/issues/${issue.id}`} className={secondaryButton}>
            Cancel
          </Link>
        </div>
        <IssueForm issue={issue} parents={parents} rooms={rooms} vendors={vendors} users={users} />
      </div>
    );
  }

  const byId = new Map(issues.map((i) => [i.id, i]));
  const blockers = issue.openBlockerIds.map((b) => ({
    id: b,
    title: byId.get(b)?.title ?? "another issue",
  }));
  const names: NameLookup = Object.fromEntries([
    ...users.map((u) => [u.id, u.name]),
    ...rooms.map((r) => [r.id, r.name]),
    ...vendors.map((v) => [v.id, v.name]),
    ...issues.map((i) => [i.id, `“${i.title}”`]),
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
    <IssueEditor issue={issue}>
      <IssueHeader
        ancestors={detail.ancestors.map(({ id, title }) => ({ id, title }))}
        blockers={blockers}
        mapHref={dependencyMapHref(detail)}
      />
      {/* Phones: progress, details, then everything else. Desktop: details in a sticky rail. */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,1fr)_340px]">
        <div className="lg:col-start-1">
          <ProgressSlider />
        </div>
        <aside className="lg:sticky lg:top-20 lg:col-start-2 lg:row-span-2 lg:row-start-1 lg:self-start">
          <DetailsPanel
            rooms={rooms}
            vendors={vendors}
            users={users}
            parents={parents}
            today={today}
          />
        </aside>
        <div className="min-w-0 space-y-6 lg:col-start-1">
          <Card>
            <SectionHeader title="Description" color={SECTION_COLORS[3]} />
            <DescriptionField />
          </Card>
          <NotesSection issueId={issue.id} notes={detail.notes} meId={me.id} meName={me.name} />
          <ChildrenSection issue={issue} items={detail.children} today={today} />
          <DependenciesSection detail={detail} candidates={candidates} today={today} />
          {detail.related.length > 0 && <RelatedSection detail={detail} today={today} />}
          <BudgetSection />
          <QuotesSection issueId={issue.id} quotes={detail.quotes} vendors={vendors} />
          <Card>
            <SectionHeader
              title="Photos & files"
              color={SECTION_COLORS[1]}
              count={detail.attachments.length || undefined}
            />
            <AttachmentsPanel issueId={issue.id} attachments={detail.attachments} />
          </Card>
          <ActivityTimeline entries={detail.activity} names={names} />
        </div>
      </div>
    </IssueEditor>
  );
}
