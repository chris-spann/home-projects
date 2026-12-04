// Description steps as a checklist. A step is a numbered line ("1. Dig the trench", "2) …") or a
// task-list line ("- [ ] Buy pipe"). Ticking one writes the mark into the description itself
// ("1. [x] Dig the trench"), so it travels with the text, shows up in history, and needs no
// separate storage. Shared by the server and the browser.

export interface ChecklistStep {
  /** 1-based position among the description's steps (not the number written on the line). */
  index: number;
  /** Line number in the description, 0-based. */
  line: number;
  /** The step's text without its number or tick mark. */
  text: string;
  done: boolean;
}

// prefix (indent + "1." / "1)" / "-" / "*"), optional "[ ]"/"[x]", then the text.
const NUMBERED = /^(\s*\d{1,3}[.)]\s+)(?:\[( |x|X)\]\s*)?(.*)$/;
const TASK_LIST = /^(\s*[-*]\s+)\[( |x|X)\]\s*(.*)$/;

function match(line: string): { prefix: string; mark: string | undefined; text: string } | null {
  const m = NUMBERED.exec(line) ?? TASK_LIST.exec(line);
  if (!m || !m[3].trim()) return null;
  return { prefix: m[1], mark: m[2], text: m[3] };
}

export function parseSteps(description: string | null | undefined): ChecklistStep[] {
  if (!description) return [];
  const steps: ChecklistStep[] = [];
  description.split("\n").forEach((line, n) => {
    const m = match(line);
    if (m) {
      steps.push({
        index: steps.length + 1,
        line: n,
        text: m.text.trim(),
        done: m.mark === "x" || m.mark === "X",
      });
    }
  });
  return steps;
}

/** The description with the given steps (by `index`) ticked or unticked. */
export function setStepsDone(description: string, indexes: number[], done: boolean): string {
  const wanted = new Set(indexes);
  let index = 0;
  return description
    .split("\n")
    .map((line) => {
      const m = match(line);
      if (!m) return line;
      index++;
      if (!wanted.has(index)) return line;
      return `${m.prefix}[${done ? "x" : " "}] ${m.text}`.replace(/\s+$/, "");
    })
    .join("\n");
}

/** Whole-number percent of steps done, or null when there are no steps. */
export function stepsProgress(steps: ChecklistStep[]): number | null {
  if (!steps.length) return null;
  return Math.round((steps.filter((s) => s.done).length / steps.length) * 100);
}
