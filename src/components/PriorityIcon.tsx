import type { Priority } from "@/lib/types";

const LABEL: Record<Priority, string> = {
  urgent: "Urgent",
  high: "High",
  medium: "Medium",
  low: "Low",
};
const FILLED: Record<Exclude<Priority, "urgent">, number> = { high: 3, medium: 2, low: 1 };
const COLOR: Record<Exclude<Priority, "urgent">, string> = {
  high: "#ea580c",
  medium: "var(--ink)",
  low: "var(--muted)",
};

/** Signal-bar priority icon (1–3 bars); urgent is a red badge with "!". Server-safe, no hooks. */
export default function PriorityIcon({
  priority,
  size = 14,
}: {
  priority: Priority;
  size?: number;
}) {
  const label = `${LABEL[priority]} priority`;
  if (priority === "urgent") {
    return (
      <svg width={size} height={size} viewBox="0 0 16 16" role="img" aria-label={label}>
        <title>{label}</title>
        <rect width="16" height="16" rx="4" fill="#dc2626" />
        <rect x="7" y="3.5" width="2" height="6" rx="1" fill="#fff" />
        <circle cx="8" cy="12" r="1.2" fill="#fff" />
      </svg>
    );
  }
  const filled = FILLED[priority];
  return (
    <svg width={size} height={size} viewBox="0 0 16 16" role="img" aria-label={label}>
      <title>{label}</title>
      {[0, 1, 2].map((i) => (
        <rect
          key={i}
          x={1.5 + i * 5}
          y={10 - i * 4}
          width="3.5"
          height={4 + i * 4}
          rx="1"
          fill={i < filled ? COLOR[priority] : "#d6d3cd"}
        />
      ))}
    </svg>
  );
}
