import { getVendor, listVendors } from "@/lib/repo";
import { vendorStats } from "@/lib/projects-view/catalog";
import VendorsManager from "@/components/catalog/VendorsManager";

export const dynamic = "force-dynamic";

export default async function VendorsPage() {
  const vendors = await listVendors();
  // A household has a handful of contractors, so one detail read each is fine. getVendor
  // is the only read that exposes quotes per vendor.
  const details = await Promise.all(vendors.map((v) => getVendor(v.id)));
  const rows = vendors.map((v, i) => {
    const d = details[i];
    return { ...v, ...vendorStats(d?.issues ?? [], d?.quotes ?? []) };
  });

  return (
    <div className="space-y-8">
      <div className="max-w-2xl">
        <h1 className="mb-2 text-xl font-semibold">Contractors</h1>
        <p className="text-sm text-[var(--muted)]">
          The people you call. Keep their details handy, and see what each one is quoted on and
          working on.
        </p>
      </div>
      <VendorsManager initialVendors={rows} />
    </div>
  );
}
