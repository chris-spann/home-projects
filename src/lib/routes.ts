import type { IssueType } from "@/lib/types";

/** Where an item's own page lives: projects under /projects, tasks and subtasks under /tasks.
 *  (Either URL works for anything; the page redirects to the right one.) */
export function itemHref(item: { id: string; type: IssueType }, query = ""): string {
  return `${item.type === "epic" ? "/projects" : "/tasks"}/${item.id}${query}`;
}
