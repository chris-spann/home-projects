import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { itemHref, looksLikeId } from "@/lib/routes";
import { requireUser } from "@/lib/auth/session";
import {
  getChatThread,
  getIssueDetail,
  listIssues,
  listRooms,
  listUsers,
  listVendors,
  resolveProjectSlug,
} from "@/lib/repo";
import { sortIssues } from "@/lib/issues-view/filter";
import { todayISO } from "@/lib/issues-view/format";
import type { NameLookup } from "@/lib/issues-view/activity";
import AttachmentsPanel from "@/components/attachments/AttachmentsPanel";
import ActivityTimeline from "@/components/issues/ActivityTimeline";
import AskClaude from "@/components/issues/AskClaude";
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

export interface ItemPageProps {
  params: Promise<{ id: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}

/** The page for one project, task or subtask. `section` is the URL it was reached under;
 *  a project opened at /tasks/… (or a task at /projects/…) is sent to its proper address.
 *  Projects live at /projects/<slug> (their name); /projects/<id> and a project's old names
 *  redirect there. */
export default async function ItemPage({
  params,
  searchParams,
  section,
}: ItemPageProps & { section: "projects" | "tasks" }) {
  const { id: segment } = await params;
  const sp = await searchParams;
  const edit = sp.edit === "1" ? "?edit=1" : "";

  let id = segment;
  if (section === "projects" && !looksLikeId(segment)) {
    const project = await resolveProjectSlug(segment);
    if (!project) notFound();
    if (project.slug !== segment) redirect(`/projects/${project.slug}${edit}`);
    id = project.id;
  }
  const [me, detail] = await Promise.all([requireUser(), getIssueDetail(id)]);
  if (!detail) notFound();
  if ((detail.issue.type === "epic") !== (section === "projects")) {
    redirect(itemHref(detail.issue, edit));
  }
  if (section === "projects" && detail.issue.slug && detail.issue.slug !== segment) {
    redirect(itemHref(detail.issue, edit));
  }

  const [issues, rooms, vendors, users, chat] = await Promise.all([
    listIssues(),
    listRooms(),
    listVendors(),
    listUsers(),
    getChatThread(id),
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
          <Link href={itemHref(issue)} className={secondaryButton}>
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
    title: byId.get(b)?.title ?? "another task",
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
        ancestors={detail.ancestors.map(({ id, title, type, slug }) => ({ id, title, type, slug }))}
        blockers={blockers}
        mapHref={dependencyMapHref(detail)}
        askClaude={
          <AskClaude
            issueId={issue.id}
            issueType={issue.type}
            issueTitle={issue.title}
            initialMessages={chat}
          />
        }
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
          {issue.type === "epic" ? (
            // A project's tasks: by due date unless asked for the manual (drag) order.
            <ChildrenSection
              issue={issue}
              items={sp.order === "manual" ? detail.children : sortIssues(detail.children, "due")}
              today={today}
              order={{
                current: sp.order === "manual" ? "manual" : "due",
                dueHref: itemHref(issue),
                manualHref: itemHref(issue, "?order=manual"),
              }}
            />
          ) : (
            <ChildrenSection issue={issue} items={detail.children} today={today} />
          )}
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
