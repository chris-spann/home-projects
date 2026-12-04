import { describe, expect, it } from "vitest";
import { makeIssue } from "@/lib/issues-view/fixtures";
import type { IssueDetail, IssueWithMeta, Vendor } from "@/lib/types";
import { buildIssueContext, MAX_ACTIVITY, type ContextInput } from "./context";

const project = makeIssue({
  id: "p",
  key: 1,
  type: "epic",
  title: "Bathroom refresh",
  progressPct: 40,
  childCount: 2,
});
const task = makeIssue({
  id: "t",
  key: 2,
  parentId: "p",
  title: "Replace vanity",
  rank: "a1",
  status: "in_progress",
  progress: 50,
  progressPct: 50,
  dueDate: "2026-12-01",
  description: "1. Shut off water\n2. Disconnect drain\n3. Remove old vanity",
  vendorId: "v1",
  vendorName: "Pat's Plumbing",
  estCostCents: 45000,
});
const sub = makeIssue({
  id: "s",
  key: 3,
  type: "subtask",
  parentId: "t",
  title: "Buy new faucet",
  status: "done",
  progressPct: 100,
});
const other = makeIssue({
  id: "o",
  key: 4,
  parentId: "p",
  title: "Regrout tub",
  rank: "a2",
  blocked: true,
  openBlockerIds: ["t"],
});
const elsewhere = makeIssue({ id: "x", key: 9, type: "epic", title: "Garage shelves" });
const issues: IssueWithMeta[] = [project, task, sub, other, elsewhere];
const vendors: Vendor[] = [
  {
    id: "v1",
    name: "Pat's Plumbing",
    trade: "Plumber",
    phone: "555-0100",
    email: null,
    website: null,
    notes: "Ask for Pat, not the apprentice",
    preferredContact: "text",
  },
];

function detailFor(overrides: Partial<IssueDetail> = {}): IssueDetail {
  return {
    issue: task,
    parent: project,
    ancestors: [project],
    children: [sub],
    blockedBy: [],
    blocks: [other],
    related: [],
    links: [],
    quotes: [
      {
        id: "q1",
        issueId: "t",
        vendorId: "v1",
        vendorName: "Pat's Plumbing",
        amountCents: 42000,
        status: "pending",
        notes: "Includes haul-away",
        createdAt: "2026-11-20T00:00:00.000Z",
      },
    ],
    attachments: [],
    activity: [
      {
        id: "a1",
        issueId: "t",
        actorId: "u1",
        actorName: "Ann",
        action: "updated",
        field: "progress",
        oldValue: "0",
        newValue: "50",
        at: "2026-11-28T10:00:00.000Z",
      },
    ],
    notes: [
      {
        id: "n1",
        issueId: "t",
        authorId: "u1",
        authorName: "Ann",
        body: "Water is off; drain disconnected",
        createdAt: "2026-11-29T10:00:00.000Z",
        updatedAt: "2026-11-29T10:00:00.000Z",
      },
    ],
    ...overrides,
  };
}

function input(overrides: Partial<ContextInput> = {}): ContextInput {
  return {
    detail: detailFor(),
    issues,
    vendors,
    names: {},
    today: "2026-12-04",
    photos: [],
    ...overrides,
  };
}

describe("buildIssueContext", () => {
  it("describes the page, its description and where it sits", () => {
    const text = buildIssueContext(input());
    expect(text).toContain("<today>2026-12-04</today>");
    expect(text).toContain('The user is looking at Task HP-2 "Replace vanity"');
    expect(text).toContain(
      'Location: Project HP-1 "Bathroom refresh" > Task HP-2 "Replace vanity"',
    );
    expect(text).toContain("2. Disconnect drain");
    expect(text).toContain("Due date: 2026-12-01 (OVERDUE)");
    expect(text).toContain("Estimated cost: $450.00");
    expect(text).toMatch(/Blocks \(waiting on this\):\n {2}- Task HP-4 "Regrout tub".*BLOCKED/);
  });

  it("includes the whole project tree, in order, with the current page marked", () => {
    const tree = buildIssueContext(input()).split("<project_tree")[1].split("</project_tree>")[0];
    const lines = tree.trim().split("\n").slice(1);
    expect(lines[0]).toMatch(/^- Project HP-1 "Bathroom refresh": .*40% done/);
    expect(lines[1]).toMatch(
      /^ {2}- Task HP-2 "Replace vanity": In Progress · 50% done.*<-- THE PAGE/,
    );
    expect(lines[2]).toMatch(/^ {4}- Subtask HP-3 "Buy new faucet": Done · 100% done/);
    expect(lines[3]).toMatch(/^ {2}- Task HP-4 "Regrout tub"/);
    expect(tree).not.toContain("Garage shelves");
  });

  it("includes notes, history, quotes and the contractor's details", () => {
    const text = buildIssueContext(input());
    expect(text).toContain("- 2026-11-29, Ann: Water is off; drain disconnected");
    expect(text).toMatch(/- 2026-11-28: Ann .*progress/);
    expect(text).toContain("- Pat's Plumbing: $420.00, pending (Includes haul-away)");
    expect(text).toContain("phone: 555-0100");
    expect(text).toContain("Notes: Ask for Pat, not the apprentice");
  });

  it("keeps only the most recent history", () => {
    const activity = Array.from({ length: MAX_ACTIVITY + 10 }, (_, n) => ({
      ...detailFor().activity[0],
      id: `a${n}`,
      at: new Date(Date.UTC(2026, 0, 1 + n)).toISOString(),
    }));
    const text = buildIssueContext(input({ detail: detailFor({ activity }) }));
    const history = text.split("<history")[1].split("</history>")[0];
    expect(history.trim().split("\n")).toHaveLength(MAX_ACTIVITY + 1);
    expect(history).toContain("2026-02-19"); // the newest
    expect(history).not.toContain("2026-01-01");
  });

  it("numbers the attached photos and says why others were left out", () => {
    const text = buildIssueContext(
      input({
        photos: [
          { filename: "before.jpg", kind: "before", included: true },
          {
            filename: "huge.jpg",
            kind: "photo",
            included: false,
            skippedReason: "file too large to send",
          },
          { filename: "leak.png", kind: "photo", included: true },
        ],
      }),
    );
    expect(text).toContain("- Image 1: before.jpg (before)");
    expect(text).toContain("- Not attached: huge.jpg (photo) — file too large to send");
    expect(text).toContain("- Image 2: leak.png (photo)");
    expect(text).toContain("The included images follow, in this order.");
  });

  it("works for a project page and a task with no project", () => {
    const onProject = buildIssueContext(
      input({
        detail: detailFor({ issue: project, parent: null, ancestors: [], children: [task, other] }),
      }),
    );
    expect(onProject).toMatch(/- Project HP-1 "Bathroom refresh".*<-- THE PAGE/);
    expect(onProject).toContain("Subtask HP-3");

    const loose = makeIssue({ id: "l", key: 7, title: "Fix doorbell" });
    const alone = buildIssueContext(
      input({
        issues: [...issues, loose],
        detail: detailFor({
          issue: loose,
          parent: null,
          ancestors: [],
          children: [],
          blocks: [],
          quotes: [],
          notes: [],
        }),
      }),
    );
    expect(alone).toMatch(/<project_tree root="Fix doorbell">\n- Task HP-7 "Fix doorbell"/);
    expect(alone).toContain("(no notes yet)");
    expect(alone).toContain("Quotes: none");
  });
});
