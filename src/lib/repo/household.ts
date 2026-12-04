// Household-wide settings: the home profile Claude is given, and Claude usage totals.
import { gte, sql } from "drizzle-orm";
import * as t from "@/lib/db/schema";
import { EMPTY_HOME_PROFILE, type HomeProfile } from "@/lib/types";
import { getRepoDb } from "./db";
import { ValidationError } from "./errors";

const HOME_PROFILE_KEY = "homeProfile";

export async function getHomeProfile(): Promise<HomeProfile> {
  const db = await getRepoDb();
  const [row] = await db
    .select({ value: t.householdSettings.value })
    .from(t.householdSettings)
    .where(sql`${t.householdSettings.key} = ${HOME_PROFILE_KEY}`)
    .limit(1);
  if (!row) return { ...EMPTY_HOME_PROFILE };
  try {
    return { ...EMPTY_HOME_PROFILE, ...(JSON.parse(row.value) as Partial<HomeProfile>) };
  } catch {
    return { ...EMPTY_HOME_PROFILE };
  }
}

export async function saveHomeProfile(profile: HomeProfile, actorId: string): Promise<HomeProfile> {
  const year = profile.yearBuilt;
  if (year != null && (!Number.isInteger(year) || year < 1600 || year > 2100)) {
    throw new ValidationError("Year built doesn't look right");
  }
  const clean: HomeProfile = {
    city: profile.city.trim().slice(0, 100),
    region: profile.region.trim().slice(0, 100),
    postalCode: profile.postalCode.trim().slice(0, 20),
    country: (profile.country.trim() || "US").slice(0, 2).toUpperCase(),
    yearBuilt: year,
    homeType: profile.homeType.trim().slice(0, 200),
    about: profile.about.trim().slice(0, 10_000),
  };
  const db = await getRepoDb();
  const value = JSON.stringify(clean);
  await db
    .insert(t.householdSettings)
    .values({ key: HOME_PROFILE_KEY, value, updatedBy: actorId })
    .onConflictDoUpdate({
      target: t.householdSettings.key,
      set: { value, updatedBy: actorId, updatedAt: new Date() },
    });
  return clean;
}

export async function recordAiUsage(row: {
  issueId: string | null;
  userId: string | null;
  model: string;
  inputTokens: number;
  outputTokens: number;
  cacheWriteTokens: number;
  cacheReadTokens: number;
  webSearches: number;
  costMicros: number;
}): Promise<void> {
  const db = await getRepoDb();
  await db.insert(t.aiUsage).values(row);
}

export interface UsageTotals {
  answers: number;
  costMicros: number;
}

/** Answers and estimated cost since `from` (inclusive). */
export async function aiUsageSince(from: Date): Promise<UsageTotals> {
  const db = await getRepoDb();
  const [row] = await db
    .select({
      answers: sql<number>`count(*)::int`,
      costMicros: sql<number>`coalesce(sum(${t.aiUsage.costMicros}), 0)::bigint`,
    })
    .from(t.aiUsage)
    .where(gte(t.aiUsage.createdAt, from));
  return { answers: Number(row?.answers ?? 0), costMicros: Number(row?.costMicros ?? 0) };
}
