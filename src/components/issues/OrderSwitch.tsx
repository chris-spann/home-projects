import Link from "next/link";

/** How a list of tasks is ordered, with links to switch. */
export interface ChildOrder {
  current: "due" | "manual";
  dueHref: string;
  manualHref: string;
}

/** "Order: Due date | Manual". Links, so the choice lives in the URL (?order=manual). */
export default function OrderSwitch({
  order,
  className = "",
}: {
  order: ChildOrder;
  className?: string;
}) {
  const option = (value: ChildOrder["current"], href: string, label: string) => {
    const active = order.current === value;
    return (
      <Link
        href={href}
        replace
        scroll={false}
        aria-current={active ? "true" : undefined}
        className={`rounded-md px-2 py-0.5 ${
          active
            ? "bg-[var(--surface)] font-medium text-[var(--ink)] shadow-sm ring-1 ring-[var(--border)] ring-inset"
            : "text-[var(--muted)] hover:text-[var(--accent)]"
        }`}
      >
        {label}
      </Link>
    );
  };
  return (
    <div className={`flex items-center gap-2 text-xs ${className}`}>
      <span className="text-[var(--muted)]">Order:</span>
      <div className="flex items-center gap-0.5 rounded-lg bg-[var(--bg)] p-0.5">
        {option("due", order.dueHref, "Due date")}
        {option("manual", order.manualHref, "Manual")}
      </div>
    </div>
  );
}
