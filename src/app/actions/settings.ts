"use server";
import { z } from "zod";
import { requireUser } from "@/lib/auth/session";
import { setUserSetting } from "@/lib/repo";
import {
  COLUMNS,
  ISSUE_COLUMNS_SETTING,
  normalizeColumns,
  type ColumnPref,
} from "@/lib/issues-view/columns";
import type { ActionResult } from "./result";

const columnIds = COLUMNS.map((c) => c.id) as [string, ...string[]];
const prefsSchema = z
  .array(z.object({ id: z.enum(columnIds), visible: z.boolean() }))
  .max(COLUMNS.length);

/** Save the signed-in user's issue-list columns (order + visibility). */
export async function saveIssueColumnsAction(
  prefs: ColumnPref[],
): Promise<ActionResult<ColumnPref[]>> {
  const user = await requireUser();
  const parsed = prefsSchema.safeParse(prefs);
  if (!parsed.success) return { ok: false, error: "Couldn't save those columns" };
  const normalized = normalizeColumns(parsed.data);
  try {
    await setUserSetting(user.id, ISSUE_COLUMNS_SETTING, JSON.stringify(normalized));
    return { ok: true, data: normalized };
  } catch {
    return { ok: false, error: "Couldn't save your column settings — try again" };
  }
}
