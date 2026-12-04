import { describe, expect, it } from "vitest";
import { parseSteps, setStepsDone, stepsProgress } from "./checklist";

const DESC = `STEPS
1. Mark the route with paint.
2) Call 811.
3. [x] Wait for the marks.
TIP: Lay it out dry first.
- [ ] Buy pipe
- Not a step (plain bullet)
4.
LINKS:
- https://example.com`;

describe("checklist", () => {
  it("finds numbered and task-list steps, with their ticks", () => {
    expect(parseSteps(DESC)).toEqual([
      { index: 1, line: 1, text: "Mark the route with paint.", done: false },
      { index: 2, line: 2, text: "Call 811.", done: false },
      { index: 3, line: 3, text: "Wait for the marks.", done: true },
      { index: 4, line: 5, text: "Buy pipe", done: false },
    ]);
    expect(parseSteps(null)).toEqual([]);
    expect(parseSteps("Just some notes.")).toEqual([]);
  });

  it("ticks and unticks steps in place, leaving everything else alone", () => {
    const ticked = setStepsDone(DESC, [1, 4], true);
    expect(ticked.split("\n")[1]).toBe("1. [x] Mark the route with paint.");
    expect(ticked.split("\n")[5]).toBe("- [x] Buy pipe");
    expect(ticked.split("\n")[6]).toBe("- Not a step (plain bullet)");
    const unticked = setStepsDone(ticked, [3], false);
    expect(unticked.split("\n")[3]).toBe("3. [ ] Wait for the marks.");
    expect(parseSteps(unticked).map((s) => s.done)).toEqual([true, false, false, true]);
  });

  it("works out progress from the ticks", () => {
    expect(stepsProgress(parseSteps(DESC))).toBe(25);
    expect(stepsProgress(parseSteps(setStepsDone(DESC, [1, 2, 3, 4], true)))).toBe(100);
    expect(stepsProgress([])).toBeNull();
  });
});
