import { describe, expect, it } from "vitest";
import { computeRollups, formatCents } from "./rollup";

const n = (
  id: string,
  parentId: string | null,
  estCostCents: number | null,
  actualCostCents: number | null,
) => ({ id, parentId, estCostCents, actualCostCents });

describe("computeRollups", () => {
  const issues = [
    n("epic", null, 100, null), // own estimate only
    n("t1", "epic", 1000, 1200), // over by 200
    n("t2", "epic", null, 500), // actual only: excluded from variance
    n("s1", "t1", 300, 250), // under by 50
    n("s2", "t1", null, null),
    n("other", null, 50, 50),
  ];
  const r = computeRollups(issues);

  it("sums own + all descendants, treating null as 0", () => {
    expect(r.get("epic")).toEqual({ estCents: 1400, actualCents: 1950, varianceCents: 150 });
    expect(r.get("t1")).toEqual({ estCents: 1300, actualCents: 1450, varianceCents: 150 });
  });

  it("only counts variance where both est and actual are present", () => {
    expect(r.get("t2")).toEqual({ estCents: 0, actualCents: 500, varianceCents: 0 });
    expect(r.get("s1")!.varianceCents).toBe(-50);
  });

  it("handles leaves and unrelated trees", () => {
    expect(r.get("s2")).toEqual({ estCents: 0, actualCents: 0, varianceCents: 0 });
    expect(r.get("other")).toEqual({ estCents: 50, actualCents: 50, varianceCents: 0 });
  });

  it("does not loop forever on corrupt parent cycles", () => {
    const loop = computeRollups([n("a", "b", 1, null), n("b", "a", 2, null)]);
    expect(loop.get("a")!.estCents).toBe(3);
  });
});

describe("formatCents", () => {
  it("formats dollars", () => {
    expect(formatCents(0)).toBe("$0.00");
    expect(formatCents(123456)).toBe("$1,234.56");
    expect(formatCents(-1205)).toBe("-$12.05");
  });
});
