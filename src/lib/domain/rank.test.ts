import { describe, expect, it } from "vitest";
import { compareRank, maxRank, minRank, rankAtEnd, rankBetween, sortByRank } from "./rank";

describe("rank helpers", () => {
  it("compares by code point, not locale (uppercase sorts before lowercase)", () => {
    expect(compareRank("Zz", "a0")).toBe(-1);
    expect(compareRank("a0", "a0")).toBe(0);
    expect(
      sortByRank([{ rank: "a1" }, { rank: "Zz" }, { rank: "a0V" }]).map((x) => x.rank),
    ).toEqual(["Zz", "a0V", "a1"]);
  });

  it("finds min/max", () => {
    expect(maxRank([])).toBeNull();
    expect(minRank(["a2", "a0", "a1"])).toBe("a0");
    expect(maxRank(["a2", "a0", "a1"])).toBe("a2");
  });

  it("appends after every existing rank", () => {
    const first = rankAtEnd([]);
    const second = rankAtEnd([first]);
    const third = rankAtEnd([second, first]);
    expect(first < second && second < third).toBe(true);
  });

  it("places strictly between neighbours", () => {
    const a = rankAtEnd([]);
    const b = rankAtEnd([a]);
    const mid = rankBetween(a, b);
    expect(a < mid && mid < b).toBe(true);
    expect(rankBetween(null, a) < a).toBe(true);
    expect(rankBetween(b, null) > b).toBe(true);
  });

  it("survives many inserts at the same spot", () => {
    let lo = rankAtEnd([]);
    const hi = rankAtEnd([lo]);
    for (let i = 0; i < 50; i++) {
      const next = rankBetween(lo, hi);
      expect(lo < next && next < hi).toBe(true);
      lo = next;
    }
  });

  it("recovers from equal/out-of-order neighbours by landing right after `after`", () => {
    const a = rankAtEnd([]);
    const b = rankAtEnd([a]);
    const c = rankAtEnd([b]);
    const r = rankBetween(b, b, [a, b, c]);
    expect(b < r && r < c).toBe(true);
    const r2 = rankBetween(c, a, [a, b, c]);
    expect(r2 > c).toBe(true);
  });
});
