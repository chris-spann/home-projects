import { describe, expect, it } from "vitest";
import {
  centsToInput,
  formatDate,
  formatTimestamp,
  isOverdue,
  ownVariance,
  parseDollars,
  todayISO,
  varianceTone,
} from "./format";

describe("dates", () => {
  it("todayISO pads month and day", () => {
    expect(todayISO(new Date(2026, 0, 5))).toBe("2026-01-05");
  });

  it("formatDate omits the year when it matches today's", () => {
    expect(formatDate("2026-12-01", "2026-11-30")).toBe("Dec 1");
    expect(formatDate("2027-01-09", "2026-11-30")).toBe("Jan 9, 2027");
    expect(formatDate("2027-01-09")).toBe("Jan 9, 2027");
    expect(formatDate(null)).toBe("—");
  });

  it("formatTimestamp renders local 12-hour time", () => {
    const iso = new Date(2026, 10, 30, 15, 4).toISOString();
    expect(formatTimestamp(iso)).toBe("Nov 30, 2026 · 3:04 PM");
    expect(formatTimestamp(new Date(2026, 10, 30, 0, 30).toISOString())).toBe(
      "Nov 30, 2026 · 12:30 AM",
    );
    expect(formatTimestamp("2026-11-30T18:05:00.000Z", { utc: true })).toBe(
      "Nov 30, 2026 · 6:05 PM UTC",
    );
    expect(formatTimestamp("nope")).toBe("nope");
  });

  it("isOverdue only for open issues past their due date", () => {
    expect(isOverdue({ dueDate: "2026-11-29", status: "todo" }, "2026-11-30")).toBe(true);
    expect(isOverdue({ dueDate: "2026-11-30", status: "todo" }, "2026-11-30")).toBe(false);
    expect(isOverdue({ dueDate: "2026-11-29", status: "done" }, "2026-11-30")).toBe(false);
    expect(isOverdue({ dueDate: null, status: "todo" }, "2026-11-30")).toBe(false);
  });
});

describe("money", () => {
  it("parseDollars accepts common formats", () => {
    expect(parseDollars("")).toEqual({ ok: true, cents: null });
    expect(parseDollars("  ")).toEqual({ ok: true, cents: null });
    expect(parseDollars("80")).toEqual({ ok: true, cents: 8000 });
    expect(parseDollars("$1,250.5")).toEqual({ ok: true, cents: 125050 });
    expect(parseDollars("0.07")).toEqual({ ok: true, cents: 7 });
    expect(parseDollars(".5")).toEqual({ ok: true, cents: 50 });
    expect(parseDollars("19.99")).toEqual({ ok: true, cents: 1999 });
  });

  it("parseDollars rejects junk", () => {
    expect(parseDollars("abc").ok).toBe(false);
    expect(parseDollars("-5").ok).toBe(false);
    expect(parseDollars("1.234").ok).toBe(false);
  });

  it("centsToInput round-trips", () => {
    expect(centsToInput(null)).toBe("");
    expect(centsToInput(125000)).toBe("1250");
    expect(centsToInput(12550)).toBe("125.50");
    expect(parseDollars(centsToInput(12550))).toEqual({ ok: true, cents: 12550 });
  });

  it("variance", () => {
    expect(ownVariance(100, 150)).toBe(50);
    expect(ownVariance(null, 150)).toBeNull();
    expect(varianceTone(50)).toBe("over");
    expect(varianceTone(-1)).toBe("under");
    expect(varianceTone(0)).toBe("even");
  });
});
