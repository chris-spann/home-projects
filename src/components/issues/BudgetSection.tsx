"use client";

import { SECTION_COLORS, formatCents } from "@/lib/ui";
import { VARIANCE_CLASS, ownVariance, varianceTone } from "@/lib/issues-view/format";
import { Card, SectionHeader } from "./bits";
import { useIssueEditor } from "./editor/IssueEditor";
import { NumberProperty } from "./editor/fields";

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
    <div className="min-w-0">
      <div className="mb-1 text-xs font-medium text-[var(--muted)]">{label}</div>
      <div className="text-lg">{children}</div>
    </div>
  );
}

/** Estimate and actual are typed straight in; variance and roll-ups follow. */
export default function BudgetSection() {
  const { issue, save } = useIssueEditor();
  const hasChildren = issue.childCount > 0;
  return (
    <Card>
      <SectionHeader title="Budget" color={SECTION_COLORS[2]} />
      <div className="grid grid-cols-3 gap-4">
        <Stat label="Estimate">
          <span className="-ml-1 flex">
            <NumberProperty
              label="Estimated cost"
              kind="dollars"
              inputClassName="w-full min-w-0 !px-1.5 !text-lg"
              value={issue.estCostCents}
              onChange={(estCostCents) => save({ estCostCents })}
            />
          </span>
        </Stat>
        <Stat label="Actual">
          <span className="-ml-1 flex">
            <NumberProperty
              label="Actual cost"
              kind="dollars"
              inputClassName="w-full min-w-0 !px-1.5 !text-lg"
              value={issue.actualCostCents}
              onChange={(actualCostCents) => save({ actualCostCents })}
            />
          </span>
        </Stat>
        <Stat label="Variance">
          <span className="text-base">
            <Variance cents={ownVariance(issue.estCostCents, issue.actualCostCents)} />
          </span>
        </Stat>
      </div>
      {hasChildren && (
        <div className="mt-4 border-t border-[var(--border)] pt-4">
          <p className="mb-2 text-xs text-[var(--muted)]">Including everything inside it</p>
          <div className="grid grid-cols-3 gap-4">
            <Stat label="Total estimate">{formatCents(issue.rollup.estCents)}</Stat>
            <Stat label="Total actual">{formatCents(issue.rollup.actualCents)}</Stat>
            <Stat label="Total variance">
              <span className="text-base">
                <Variance cents={issue.rollup.varianceCents} />
              </span>
            </Stat>
          </div>
        </div>
      )}
    </Card>
  );
}
