// SSR render check: every issues component renders with realistic data (no DOM needed).
import { DEFAULT_COLUMNS } from "@/lib/issues-view/columns";
import { describe, expect, it, vi } from "vitest";
import { renderToString } from "react-dom/server";

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push() {}, replace() {}, refresh() {} }),
  usePathname: () => "/",
}));

import { makeIssue } from "@/lib/issues-view/fixtures";
import { DEFAULT_LIST_PARAMS } from "@/lib/issues-view/params";
import IssueTable from "./IssueTable";
import IssueFilters from "./IssueFilters";
import IssueForm from "./IssueForm";
import IssueHeader from "./IssueHeader";
import IssueEditor from "./editor/IssueEditor";
import DetailsPanel from "./editor/DetailsPanel";
import ProgressSlider from "./editor/ProgressSlider";
import { DescriptionField } from "./editor/fields";
import NotesSection from "./NotesSection";
import ChildrenSection from "./ChildrenSection";
import { DependenciesSection, RelatedSection } from "./LinksSections";
import BudgetSection from "./BudgetSection";
import QuotesSection from "./QuotesSection";
import ActivityTimeline from "./ActivityTimeline";
import type { IssueDetail } from "@/lib/types";

const epic = makeIssue({
  id: "e",
  key: 1,
  type: "epic",
  title: "Kitchen remodel",
  childCount: 2,
  doneChildCount: 1,
  rollup: { estCents: 500000, actualCents: 520000, varianceCents: 20000 },
});
const task = makeIssue({
  id: "t",
  key: 2,
  parentId: "e",
  title: "Tile backsplash",
  blocked: true,
  openBlockerIds: ["b"],
  onHold: true,
  onHoldReason: "waiting on tile",
  dueDate: "2026-11-01",
  estCostCents: 120000,
});
const blocker = makeIssue({ id: "b", key: 3, title: "Order tile", status: "done" });

const strip = (s: string) => s.replace(/<!-- -->/g, "");
describe("issues components render", () => {
  it("renders list", () => {
    const html = strip(
      renderToString(
        <>
          <IssueFilters
            params={DEFAULT_LIST_PARAMS}
            counts={{ all: 2, backlog: 0, todo: 2, in_progress: 0, done: 1, wont_do: 0 }}
            rooms={[{ id: "r", name: "Kitchen", color: null }]}
            users={[{ id: "u", name: "Dev", email: "d@x" }]}
          />
          <IssueTable
            rows={[
              { issue: epic, blockers: [], parent: null },
              {
                issue: task,
                blockers: ["Order cabinets"],
                parent: { id: "e", title: "Kitchen remodel", type: "epic" },
              },
            ]}
            columns={DEFAULT_COLUMNS}
            rankIds={["e", "t", "b"]}
            sort="rank"
            today="2026-11-30"
            filtered
          />
        </>,
      ),
    );
    expect(html).toContain("Waiting on: Order cabinets");
    expect(html).toContain("On hold");
    // Issue keys are an opt-in column now; hidden by default.
    expect(html).not.toContain("HP-2");
    expect(html).toContain("Kitchen remodel");
  });

  it("renders form and detail", () => {
    const detail: IssueDetail = {
      issue: epic,
      parent: null,
      ancestors: [],
      children: [task],
      blockedBy: [blocker],
      blocks: [],
      related: [],
      links: [{ id: "l", sourceId: "b", targetId: "e", type: "blocks" }],
      quotes: [
        {
          id: "q",
          issueId: "e",
          vendorId: "v",
          vendorName: "Ace",
          amountCents: 99900,
          status: "pending",
          notes: null,
          createdAt: "2026-11-01T10:00:00Z",
        },
      ],
      attachments: [],
      notes: [],
      activity: [
        {
          id: "a",
          issueId: "e",
          actorId: "u",
          actorName: "Dev",
          action: "updated",
          field: "status",
          oldValue: "todo",
          newValue: "in_progress",
          at: "2026-11-30T12:00:00Z",
        },
      ],
    };
    const html = strip(
      renderToString(
        <>
          <IssueForm issue={task} parents={[epic, task]} rooms={[]} vendors={[]} users={[]} />
          <IssueForm
            defaults={{ type: "subtask", parentId: "e" }}
            parents={[epic, task]}
            rooms={[]}
            vendors={[]}
            users={[]}
          />
          <IssueEditor issue={{ ...task, progress: 40, progressPct: 40 }}>
            <IssueHeader
              ancestors={[{ id: "e", title: "Kitchen remodel" }]}
              blockers={[{ id: "b", title: "Order cabinets" }]}
              mapHref="/graph"
            />
            <ProgressSlider />
            <DescriptionField />
            <DetailsPanel rooms={[]} vendors={[]} users={[]} parents={[epic]} today="2026-11-30" />
            <BudgetSection />
          </IssueEditor>
          <IssueEditor issue={epic}>
            <BudgetSection />
          </IssueEditor>
          <NotesSection
            issueId="t"
            meId="u"
            meName="Dev"
            notes={[
              {
                id: "n",
                authorId: "u",
                authorName: "Dev",
                body: "Bought the cartridge",
                createdAt: "2026-11-29T10:00:00Z",
                updatedAt: "2026-11-29T10:00:00Z",
              },
            ]}
          />
          <ChildrenSection issue={epic} items={[task]} today="2026-11-30" />
          <DependenciesSection
            detail={detail}
            candidates={[epic, task, blocker]}
            today="2026-11-30"
          />
          <RelatedSection detail={detail} today="2026-11-30" />
          <QuotesSection
            issueId="e"
            quotes={detail.quotes}
            vendors={[
              {
                id: "v",
                name: "Ace",
                preferredContact: null,
                trade: null,
                phone: null,
                email: null,
                website: null,
                notes: null,
              },
            ]}
          />
          <ActivityTimeline entries={detail.activity} names={{}} />
        </>,
      ),
    );
    expect(html).toContain("Dev changed status from To Do");
    expect(html).toContain("$200 over");
    expect(html).toContain("Remove link to");
    expect(html).not.toMatch(/HP-\d/);
    expect(html).toContain("Waiting on Order cabinets");
    expect(html).toContain("Bought the cartridge");
    expect(html).toContain("40");
    expect(html).toContain("0/1");
  });
});
