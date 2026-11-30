import { describe, expect, it } from "vitest";
import { orderRows, planMove } from "./reorder";

const ids = ["a", "b", "c", "d", "e"];

describe("planMove", () => {
  it("moving down lands after the target", () => {
    expect(planMove(ids, "b", "d")).toEqual({
      afterId: "d",
      beforeId: "e",
      order: ["a", "c", "d", "b", "e"],
    });
  });

  it("moving up lands before the target", () => {
    expect(planMove(ids, "d", "b")).toEqual({
      afterId: "a",
      beforeId: "b",
      order: ["a", "d", "b", "c", "e"],
    });
  });

  it("uses null at the ends", () => {
    expect(planMove(ids, "c", "a")).toMatchObject({ afterId: null, beforeId: "a" });
    expect(planMove(ids, "c", "e")).toMatchObject({ afterId: "e", beforeId: null });
  });

  it("uses neighbours from the full list, not a filtered subset", () => {
    // Visible rows might be only b and d; dropping b on d must still land between d and e.
    expect(planMove(ids, "b", "d")).toMatchObject({ afterId: "d", beforeId: "e" });
  });

  it("returns null for no-ops and unknown ids", () => {
    expect(planMove(ids, "a", "a")).toBeNull();
    expect(planMove(ids, "zz", "a")).toBeNull();
    expect(planMove(ids, "a", "zz")).toBeNull();
  });
});

describe("orderRows", () => {
  it("re-sorts a subset to follow the given order", () => {
    const rows = [{ id: "b" }, { id: "d" }, { id: "q" }];
    expect(orderRows(rows, ["d", "a", "b"]).map((r) => r.id)).toEqual(["d", "b", "q"]);
  });
});
