import { getVendor, listVendors, ratingSummaries } from "@/lib/repo";
import { vendorStats } from "@/lib/projects-view/catalog";
import VendorsManager from "@/components/catalog/VendorsManager";

export const dynamic = "force-dynamic";

export default async function VendorsPage() {
  const [vendors, ratings] = await Promise.all([listVendors(), ratingSummaries()]);
  // A household has a handful of contractors, so one detail read each is fine. getVendor
  // is the only read that exposes quotes per vendor.
  const details = await Promise.all(vendors.map((v) => getVendor(v.id)));
  const rows = vendors.map((v, i) => {
    const d = details[i];
    return {
      ...v,
      ...vendorStats(d?.issues ?? [], d?.quotes ?? []),
      rating: ratings.get(v.id) ?? { average: null, count: 0 },
    };
  });

  return (
    <div className="space-y-8">
      <div className="max-w-2xl">
        <h1 className="mb-2 text-xl font-semibold">Contractors</h1>
        <p className="text-sm text-[var(--muted)]">
          The people you call. Keep their details handy, rate their work, and see what each one is
          quoted on and working on. Add anyone you&apos;ve used, even before you tracked a job here.
        </p>
      </div>
      <VendorsManager initialVendors={rows} />
    </div>
  );
}
