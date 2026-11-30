import { describe, expect, it } from "vitest";
import {
  blankToNull,
  budgetDisplay,
  dueState,
  formatDate,
  isHexColor,
  normalizeHex,
  telHref,
  todayIso,
  websiteHref,
} from "./format";
import { roomStats, vendorStats } from "./catalog";

describe("budgetDisplay", () => {
  it("shows dashes when nothing has been entered", () => {
    expect(budgetDisplay({ estCents: 0, actualCents: 0, varianceCents: 0 })).toEqual({
      est: "—",
      actual: "—",
      variance: "—",
      tone: "none",
    });
  });

  it("marks overspend red-toned and underspend green-toned", () => {
    expect(
      budgetDisplay({ estCents: 100_000, actualCents: 112_000, varianceCents: 12_000 }),
    ).toEqual({ est: "$1,000", actual: "$1,120", variance: "$120 over", tone: "over" });
    expect(
      budgetDisplay({ estCents: 100_000, actualCents: 95_050, varianceCents: -4_950 }),
    ).toEqual({ est: "$1,000", actual: "$950.50", variance: "$49.50 under", tone: "under" });
  });

  it("reads 'On budget' when actuals match estimates exactly", () => {
    expect(budgetDisplay({ estCents: 5_000, actualCents: 5_000, varianceCents: 0 }).variance).toBe(
      "On budget",
    );
  });

  it("has nothing to compare when only estimates exist", () => {
    expect(budgetDisplay({ estCents: 5_000, actualCents: 0, varianceCents: 0 })).toMatchObject({
      est: "$50",
      variance: "—",
      tone: "none",
    });
  });
});

describe("dates", () => {
  it("formats date-only strings without timezone drift", () => {
    expect(formatDate("2026-12-01", "2026-11-30")).toBe("Dec 1");
    expect(formatDate("2027-01-31", "2026-11-30")).toBe("Jan 31, 2027");
    expect(formatDate("2027-01-31")).toBe("Jan 31, 2027");
    expect(formatDate(null)).toBe("—");
  });

  it("flags overdue and soon-due open work", () => {
    expect(dueState("2026-11-29", "2026-11-30", false)).toBe("overdue");
    expect(dueState("2026-12-07", "2026-11-30", false)).toBe("soon");
    expect(dueState("2026-12-08", "2026-11-30", false)).toBe("ok");
    expect(dueState("2026-11-29", "2026-11-30", true)).toBe("none");
    expect(dueState(null, "2026-11-30", false)).toBe("none");
  });

  it("formats today as a local date", () => {
    expect(todayIso(new Date(2026, 0, 5, 23, 59))).toBe("2026-01-05");
  });
});

describe("colours and contact helpers", () => {
  it("validates and normalises hex colours", () => {
    expect(isHexColor("#abc")).toBe(true);
    expect(isHexColor("#A1B2C3")).toBe(true);
    expect(isHexColor("abc")).toBe(false);
    expect(isHexColor("#abcd")).toBe(false);
    expect(normalizeHex("#ABC")).toBe("#aabbcc");
    expect(normalizeHex(" #12AB34 ")).toBe("#12ab34");
    expect(normalizeHex("red")).toBeNull();
  });

  it("builds tel and website links", () => {
    expect(telHref("(555) 123-4567")).toBe("tel:5551234567");
    expect(telHref("+1 555 123 4567")).toBe("tel:+15551234567");
    expect(websiteHref("example.com")).toBe("https://example.com");
    expect(websiteHref("http://example.com")).toBe("http://example.com");
  });

  it("treats blank text as null", () => {
    expect(blankToNull("  ")).toBeNull();
    expect(blankToNull(" Bob ")).toBe("Bob");
  });
});

describe("catalog stats", () => {
  it("counts open issues and estimates per room", () => {
    const stats = roomStats([
      { roomId: "r1", status: "todo", estCostCents: 1_000 },
      { roomId: "r1", status: "in_progress", estCostCents: null },
      { roomId: "r1", status: "done", estCostCents: 9_999 },
      { roomId: "r2", status: "backlog", estCostCents: 500 },
      { roomId: null, status: "todo", estCostCents: 700 },
    ]);
    expect(stats.get("r1")).toEqual({ openIssues: 2, estCents: 1_000 });
    expect(stats.get("r2")).toEqual({ openIssues: 1, estCents: 500 });
    expect(stats.has("r3")).toBe(false);
  });

  it("totals accepted quotes per vendor", () => {
    expect(
      vendorStats(
        [{ status: "todo" }, { status: "wont_do" }],
        [
          { status: "accepted", amountCents: 1_000 },
          { status: "accepted", amountCents: 2_500 },
          { status: "pending", amountCents: 9_000 },
        ],
      ),
    ).toEqual({ openIssues: 1, acceptedCents: 3_500 });
    expect(vendorStats([], [{ status: "rejected", amountCents: 1 }]).acceptedCents).toBeNull();
  });
});
