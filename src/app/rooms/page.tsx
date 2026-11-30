import { listIssues, listRooms } from "@/lib/repo";
import { roomStats } from "@/lib/projects-view/catalog";
import RoomsManager from "@/components/catalog/RoomsManager";

export const dynamic = "force-dynamic";

export default async function RoomsPage() {
  const [rooms, issues] = await Promise.all([listRooms(), listIssues()]);
  const stats = roomStats(issues);
  const rows = rooms.map((r) => ({ ...r, ...(stats.get(r.id) ?? { openIssues: 0, estCents: 0 }) }));

  return (
    <div className="max-w-2xl space-y-8">
      <div>
        <h1 className="mb-2 text-xl font-semibold">Rooms</h1>
        <p className="text-sm text-[var(--muted)]">
          The places work happens. Give each room a colour so its projects are easy to spot, and
          jump straight to everything still open there.
        </p>
      </div>
      <RoomsManager initialRooms={rows} />
    </div>
  );
}
