// "Dependencies" (blocked by / blocks) and "Related" sections of the issue detail page.
import Link from "next/link";
import type { IssueDetail, IssueWithMeta } from "@/lib/types";
import { SECTION_COLORS } from "@/lib/ui";
import { findLink, type LinkDirection, type PickableIssue } from "@/lib/issues-view/links";
import { Card, SectionHeader } from "./bits";
import AddLinkPicker from "./AddLinkPicker";
import IssueMiniRow from "./IssueMiniRow";
import RemoveLinkButton from "./RemoveLinkButton";

function LinkedList({
  detail,
  items,
  dir,
  today,
  empty,
}: {
  detail: IssueDetail;
  items: IssueWithMeta[];
  dir: LinkDirection;
  today: string;
  empty: string;
}) {
  if (items.length === 0) return <p className="py-1 text-sm text-[var(--muted)]">{empty}</p>;
  return (
    <ul>
      {items.map((other) => {
        const link = findLink(detail.links, detail.issue.id, other.id, dir);
        return (
          <IssueMiniRow
            key={other.id}
            issue={other}
            today={today}
            trailing={
              link ? (
                <RemoveLinkButton linkId={link.id} label={`Remove link to ${other.title}`} />
              ) : (
                <span className="inline-block h-7 w-7" aria-hidden="true" />
              )
            }
          />
        );
      })}
    </ul>
  );
}

/** The dependency map, filtered to this issue's project when it has one. */
export function dependencyMapHref(detail: Pick<IssueDetail, "issue" | "ancestors">): string {
  const root = detail.issue.type === "epic" ? detail.issue : detail.ancestors[0];
  return root?.type === "epic" ? `/graph?project=${root.id}` : "/graph";
}

export function DependenciesSection({
  detail,
  candidates,
  today,
}: {
  detail: IssueDetail;
  candidates: PickableIssue[];
  today: string;
}) {
  const { blockedBy, blocks, related } = detail;
  const openBlockers = blockedBy.filter(
    (b) => b.status !== "done" && b.status !== "wont_do",
  ).length;
  return (
    <Card className="scroll-mt-24" id="dependencies">
      <SectionHeader
        title="Dependencies"
        color={SECTION_COLORS[0]}
        count={blockedBy.length + blocks.length || undefined}
        action={
          <Link
            href={dependencyMapHref(detail)}
            className="rounded-md px-2 py-1 text-xs font-medium text-[var(--accent)] hover:bg-[var(--accent-soft)]"
          >
            ⇢ View in map
          </Link>
        }
      />
      <h3 className="mb-1 text-xs font-medium text-[var(--muted)]">
        Waiting on{openBlockers > 0 ? ` · ${openBlockers} open` : ""}
      </h3>
      <LinkedList
        detail={detail}
        items={blockedBy}
        dir="blocked_by"
        today={today}
        empty="Nothing — this can start any time."
      />
      <h3 className="mt-4 mb-1 text-xs font-medium text-[var(--muted)]">Holding up</h3>
      <LinkedList
        detail={detail}
        items={blocks}
        dir="blocks"
        today={today}
        empty="Nothing is waiting on this."
      />
      <AddLinkPicker
        issueId={detail.issue.id}
        candidates={candidates}
        linked={{
          blocked_by: blockedBy.map((i) => i.id),
          blocks: blocks.map((i) => i.id),
          relates: related.map((i) => i.id),
        }}
      />
    </Card>
  );
}

export function RelatedSection({ detail, today }: { detail: IssueDetail; today: string }) {
  return (
    <Card>
      <SectionHeader title="Related" color={SECTION_COLORS[4]} count={detail.related.length} />
      <LinkedList
        detail={detail}
        items={detail.related}
        dir="relates"
        today={today}
        empty="No related issues. Use “Relates to” in Dependencies to add one."
      />
    </Card>
  );
}
