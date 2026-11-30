import type { IssueWithMeta } from "@/lib/types";
import { SECTION_COLORS, formatCents } from "@/lib/ui";
import { VARIANCE_CLASS, ownVariance, varianceTone } from "@/lib/issues-view/format";
import { Card, SectionHeader } from "./bits";

function Variance({ cents }: { cents: number | null }) {
  if (cents == null) return <span className="text-[var(--muted)]">—</span>;
  const tone = varianceTone(cents);
  return (
    <span className={`font-medium ${VARIANCE_CLASS[tone]}`}>
      {tone === "even"
        ? "On budget"
        : `${formatCents(Math.abs(cents))} ${tone === "over" ? "over" : "under"}`}
    </span>
  );
}

function Stat({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div>
      <div className="eyebrow mb-1">{label}</div>
      <div className="text-lg">{children}</div>
    </div>
  );
}

export default function BudgetSection({ issue }: { issue: IssueWithMeta }) {
  const hasChildren = issue.childCount > 0;
  return (
    <Card>
      <SectionHeader title="Budget" color={SECTION_COLORS[2]} />
      <div className="grid grid-cols-3 gap-4">
        <Stat label="Estimate">{formatCents(issue.estCostCents)}</Stat>
        <Stat label="Actual">{formatCents(issue.actualCostCents)}</Stat>
        <Stat label="Variance">
          <Variance cents={ownVariance(issue.estCostCents, issue.actualCostCents)} />
        </Stat>
      </div>
      {hasChildren && (
        <div className="mt-4 border-t border-[var(--border)] pt-4">
          <p className="mb-2 text-xs text-[var(--muted)]">
            Including all {issue.childCount} children and their subtasks
          </p>
          <div className="grid grid-cols-3 gap-4">
            <Stat label="Total estimate">{formatCents(issue.rollup.estCents)}</Stat>
            <Stat label="Total actual">{formatCents(issue.rollup.actualCents)}</Stat>
            <Stat label="Total variance">
              <Variance cents={issue.rollup.varianceCents} />
            </Stat>
          </div>
        </div>
      )}
    </Card>
  );
}
