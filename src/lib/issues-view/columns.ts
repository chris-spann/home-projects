// Issue-list column preferences: which columns show and in what order, saved per user.

export type ColumnId =
  | "title"
  | "status"
  | "progress"
  | "priority"
  | "room"
  | "assignee"
  | "contractor"
  | "start"
  | "due"
  | "est"
  | "actual"
  | "updated";

export interface ColumnDef {
  id: ColumnId;
  label: string;
  align?: "right";
  /** Can't be hidden (the row needs something to read). */
  required?: boolean;
}

export const COLUMNS: ColumnDef[] = [
  { id: "title", label: "Title", required: true },
  { id: "status", label: "Status" },
  { id: "progress", label: "Progress" },
  { id: "priority", label: "Priority" },
  { id: "room", label: "Room" },
  { id: "assignee", label: "Assignee" },
  { id: "contractor", label: "Contractor" },
  { id: "start", label: "Start" },
  { id: "due", label: "Due" },
  { id: "est", label: "Est.", align: "right" },
  { id: "actual", label: "Actual", align: "right" },
  { id: "updated", label: "Updated" },
];

export const COLUMN_BY_ID = new Map(COLUMNS.map((c) => [c.id, c]));

export interface ColumnPref {
  id: ColumnId;
  visible: boolean;
}

/** user_settings key for the issue list's columns. */
export const ISSUE_COLUMNS_SETTING = "issueList.columns";

const DEFAULT_VISIBLE: ColumnId[] = [
  "title",
  "status",
  "progress",
  "priority",
  "room",
  "assignee",
  "due",
  "est",
  "actual",
];

export const DEFAULT_COLUMNS: ColumnPref[] = [
  ...DEFAULT_VISIBLE.map((id) => ({ id, visible: true })),
  ...COLUMNS.filter((c) => !DEFAULT_VISIBLE.includes(c.id)).map((c) => ({
    id: c.id,
    visible: false,
  })),
];

/**
 * Turn whatever was stored (possibly stale or hand-edited JSON) into a complete, valid list:
 * unknown and duplicate ids dropped, required columns forced visible, and columns added to the
 * app since the user last saved slotted in after their default neighbour, with default visibility.
 */
export function normalizeColumns(raw: unknown): ColumnPref[] {
  if (!Array.isArray(raw)) return DEFAULT_COLUMNS.map((c) => ({ ...c }));
  const seen = new Set<ColumnId>();
  const out: ColumnPref[] = [];
  for (const item of raw) {
    if (!item || typeof item !== "object") continue;
    const { id, visible } = item as { id?: unknown; visible?: unknown };
    if (typeof id !== "string" || !COLUMN_BY_ID.has(id as ColumnId)) continue;
    if (seen.has(id as ColumnId)) continue;
    seen.add(id as ColumnId);
    const required = COLUMN_BY_ID.get(id as ColumnId)?.required;
    out.push({ id: id as ColumnId, visible: required ? true : visible !== false });
  }
  DEFAULT_COLUMNS.forEach((def, i) => {
    if (seen.has(def.id)) return;
    // Place after the nearest earlier default column the user already has.
    let at = out.length;
    for (let j = i - 1; j >= 0; j--) {
      const k = out.findIndex((p) => p.id === DEFAULT_COLUMNS[j].id);
      if (k >= 0) {
        at = k + 1;
        break;
      }
    }
    out.splice(at, 0, { ...def });
    seen.add(def.id);
  });
  return out;
}

/** Parse the stored JSON string (or null) into preferences. */
export function parseColumnsSetting(value: string | null): ColumnPref[] {
  if (!value) return normalizeColumns(null);
  try {
    return normalizeColumns(JSON.parse(value));
  } catch {
    return normalizeColumns(null);
  }
}

export function toggleColumn(prefs: ColumnPref[], id: ColumnId): ColumnPref[] {
  if (COLUMN_BY_ID.get(id)?.required) return prefs;
  return prefs.map((p) => (p.id === id ? { ...p, visible: !p.visible } : p));
}

/** Move a column one step (-1 = earlier, +1 = later). No-op at the ends. */
export function moveColumn(prefs: ColumnPref[], id: ColumnId, delta: -1 | 1): ColumnPref[] {
  const from = prefs.findIndex((p) => p.id === id);
  const to = from + delta;
  if (from < 0 || to < 0 || to >= prefs.length) return prefs;
  const next = [...prefs];
  [next[from], next[to]] = [next[to], next[from]];
  return next;
}

/** Move `id` to sit where `targetId` is (drag and drop in the column menu). */
export function moveColumnTo(prefs: ColumnPref[], id: ColumnId, targetId: ColumnId): ColumnPref[] {
  const from = prefs.findIndex((p) => p.id === id);
  const to = prefs.findIndex((p) => p.id === targetId);
  if (from < 0 || to < 0 || from === to) return prefs;
  const next = [...prefs];
  const [moved] = next.splice(from, 1);
  next.splice(to, 0, moved);
  return next;
}

export function visibleColumns(prefs: ColumnPref[]): ColumnDef[] {
  return prefs.filter((p) => p.visible).map((p) => COLUMN_BY_ID.get(p.id)!);
}

export function isDefaultColumns(prefs: ColumnPref[]): boolean {
  return (
    prefs.length === DEFAULT_COLUMNS.length &&
    prefs.every(
      (p, i) => p.id === DEFAULT_COLUMNS[i].id && p.visible === DEFAULT_COLUMNS[i].visible,
    )
  );
}
