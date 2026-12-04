import type { Metadata } from "next";
import { requireUser } from "@/lib/auth/session";
import { getHomeProfile } from "@/lib/repo";
import HouseForm from "./HouseForm";

export const metadata: Metadata = { title: "Your house · Home Projects" };
export const dynamic = "force-dynamic";

/** The household's home profile, which Claude is given with every question. */
export default async function HousePage() {
  await requireUser();
  const profile = await getHomeProfile();
  return (
    <div className="mx-auto max-w-xl space-y-6">
      <div>
        <h1 className="text-xl font-semibold">Your house</h1>
        <p className="mt-1 text-sm text-[var(--muted)]">
          Shared by the household. Ask Claude reads this with every question, so its advice fits
          your area&apos;s codes and climate and the house&apos;s age and systems. The location also
          points its web searches at local results.
        </p>
      </div>
      <section className="rounded-xl border border-[var(--border)] bg-[var(--surface)] p-5">
        <HouseForm initial={profile} />
      </section>
    </div>
  );
}
