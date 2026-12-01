// Issues-list view state lives in the URL so filtered views can be shared/bookmarked.
// These helpers translate between searchParams and a typed ListParams object.
import { ISSUE_STATUSES, ISSUE_TYPES, type IssueStatus, type IssueType } from "@/lib/types";

export type SortKey = "rank" | "priority" | "due" | "updated";
export type ViewKey = "all" | "ready" | "blocked";

export const SORT_OPTIONS: { value: SortKey; label: string }[] = [
  { value: "rank", label: "Rank" },
  { value: "priority", label: "Priority" },
  { value: "due", label: "Due date" },
  { value: "updated", label: "Recently updated" },
];

export const VIEW_OPTIONS: { value: ViewKey; label: string }[] = [
  { value: "all", label: "All" },
  { value: "ready", label: "Ready" },
  { value: "blocked", label: "Blocked" },
];

export interface ListParams {
  status: IssueStatus | null;
  view: ViewKey;
  roomId: string | null;
  assigneeId: string | null;
  type: IssueType | null;
  q: string;
  showDone: boolean;
  sort: SortKey;
}

export const DEFAULT_LIST_PARAMS: ListParams = {
  status: null,
  view: "all",
  roomId: null,
  assigneeId: null,
  type: null,
  q: "",
  showDone: false,
  sort: "rank",
};

export type SearchParamsInput =
  Record<string, string | string[] | undefined> | URLSearchParams | null | undefined;

function getOne(sp: SearchParamsInput, key: string): string | undefined {
  if (!sp) return undefined;
  if (sp instanceof URLSearchParams) return sp.get(key) ?? undefined;
  const v = sp[key];
  return Array.isArray(v) ? v[0] : v;
}

function oneOf<T extends string>(value: string | undefined, allowed: readonly T[]): T | null {
  return value != null && (allowed as readonly string[]).includes(value) ? (value as T) : null;
}

const STATUS_VALUES = ISSUE_STATUSES.map((s) => s.value);
const TYPE_VALUES = ISSUE_TYPES.map((t) => t.value);
const SORT_VALUES = SORT_OPTIONS.map((s) => s.value);
const VIEW_VALUES = VIEW_OPTIONS.map((v) => v.value);

export function parseListParams(sp: SearchParamsInput): ListParams {
  const done = getOne(sp, "done");
  return {
    status: oneOf(getOne(sp, "status"), STATUS_VALUES),
    view: oneOf(getOne(sp, "view"), VIEW_VALUES) ?? "all",
    roomId: getOne(sp, "room") || null,
    assigneeId: getOne(sp, "assignee") || null,
    type: oneOf(getOne(sp, "type"), TYPE_VALUES),
    q: (getOne(sp, "q") ?? "").trim(),
    showDone: done === "1" || done === "true",
    sort: oneOf(getOne(sp, "sort"), SORT_VALUES) ?? "rank",
  };
}

/** Only non-default values are written, so the default view is a bare "/tasks". */
export function serializeListParams(p: ListParams): URLSearchParams {
  const out = new URLSearchParams();
  if (p.status) out.set("status", p.status);
  if (p.view !== "all") out.set("view", p.view);
  if (p.roomId) out.set("room", p.roomId);
  if (p.assigneeId) out.set("assignee", p.assigneeId);
  if (p.type) out.set("type", p.type);
  if (p.q.trim()) out.set("q", p.q.trim());
  if (p.showDone) out.set("done", "1");
  if (p.sort !== "rank") out.set("sort", p.sort);
  return out;
}

export function listHref(p: ListParams, patch: Partial<ListParams> = {}, base = "/tasks"): string {
  const qs = serializeListParams({ ...p, ...patch }).toString();
  return qs ? `${base}?${qs}` : base;
}

export function hasActiveFilters(p: ListParams): boolean {
  return (
    p.status != null ||
    p.view !== "all" ||
    p.roomId != null ||
    p.assigneeId != null ||
    p.type != null ||
    p.q !== ""
  );
}
