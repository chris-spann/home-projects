// Display progress. Leaves use their slider value; anything with children shows the average of
// its children (recursively), so a project's bar reflects the work inside it.
import type { Issue, IssuePatch } from "@/lib/types";

export interface ProgressInfo {
  pct: number;
  fromChildren: boolean;
}

type ProgressIssue = Pick<Issue, "id" | "parentId" | "status" | "progress">;

const clamp = (n: number) => Math.max(0, Math.min(100, Math.round(n)));

export function ownProgress(i: Pick<Issue, "status" | "progress">): number {
  if (i.status === "done") return 100;
  return clamp(i.progress ?? 0);
}

export function computeProgress(issues: ProgressIssue[]): Map<string, ProgressInfo> {
  const children = new Map<string, ProgressIssue[]>();
  for (const i of issues) {
    if (!i.parentId) continue;
    const list = children.get(i.parentId) ?? [];
    list.push(i);
    children.set(i.parentId, list);
  }
  const out = new Map<string, ProgressInfo>();
  const visiting = new Set<string>();

  const visit = (i: ProgressIssue): ProgressInfo => {
    const done = out.get(i.id);
    if (done) return done;
    if (visiting.has(i.id)) return { pct: ownProgress(i), fromChildren: false }; // corrupt parent loop
    visiting.add(i.id);
    const counted = (children.get(i.id) ?? []).filter((c) => c.status !== "wont_do");
    let info: ProgressInfo;
    if (i.status === "done") info = { pct: 100, fromChildren: counted.length > 0 };
    else if (counted.length === 0) info = { pct: ownProgress(i), fromChildren: false };
    else {
      const sum = counted.reduce((acc, c) => acc + visit(c).pct, 0);
      info = { pct: clamp(sum / counted.length), fromChildren: true };
    }
    visiting.delete(i.id);
    out.set(i.id, info);
    return info;
  };

  for (const i of issues) visit(i);
  return out;
}

/**
 * Apply a patch's status/progress and keep the two consistent without fighting the user:
 *  - marking an issue done fills the bar to 100%;
 *  - moving the slider off 0 on a backlog/to-do issue starts it (In Progress);
 *  - dragging a done issue's slider below 100 reopens it (In Progress);
 *  - reopening a done issue whose bar was full drops it back so it doesn't read as finished.
 * Returns the resulting { status, progress }. Shared by the server and the optimistic UI.
 */
export function syncStatusAndProgress(
  before: Pick<Issue, "status" | "progress">,
  patch: Pick<IssuePatch, "status" | "progress">,
): Pick<Issue, "status" | "progress"> {
  const statusSet = patch.status !== undefined;
  const progressSet = patch.progress !== undefined;
  let status = patch.status ?? before.status;
  let progress = progressSet ? (patch.progress ?? null) : before.progress;

  if (statusSet && !progressSet) {
    if (status === "done") progress = 100;
    else if (before.status === "done" && progress === 100) {
      progress = status === "in_progress" ? 90 : 0;
    }
  }
  if (progressSet && !statusSet) {
    const p = progress ?? 0;
    if (p > 0 && (status === "backlog" || status === "todo")) status = "in_progress";
    if (p < 100 && status === "done") status = "in_progress";
  }
  return { status, progress };
}
