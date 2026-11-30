import type { ActivityEntry } from "@/lib/types";
import { SECTION_COLORS } from "@/lib/ui";
import { formatActivity, type NameLookup } from "@/lib/issues-view/activity";
import { Card, SectionHeader } from "./bits";
import LocalTime from "./LocalTime";

export default function ActivityTimeline({
  entries,
  names,
}: {
  entries: ActivityEntry[];
  names: NameLookup;
}) {
  return (
    <Card>
      <SectionHeader
        title="Activity"
        color={SECTION_COLORS[3]}
        count={entries.length || undefined}
      />
      {entries.length === 0 ? (
        <p className="text-sm text-[var(--muted)]">No activity yet.</p>
      ) : (
        <ol className="relative ml-1 border-l border-[var(--border)]">
          {entries.map((e) => (
            <li key={e.id} className="relative pb-4 pl-4 last:pb-0">
              <span className="absolute top-1.5 -left-[4.5px] h-2 w-2 rounded-full bg-[var(--border)]" />
              <LocalTime iso={e.at} className="eyebrow block" />
              <p className="text-sm">{formatActivity(e, names)}</p>
            </li>
          ))}
        </ol>
      )}
    </Card>
  );
}
