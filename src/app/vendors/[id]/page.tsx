import Link from "next/link";
import { notFound } from "next/navigation";
import { getVendor, listIssues } from "@/lib/repo";
import { ISSUE_STATUSES, issueKey } from "@/lib/types";
import { BLOCKED_BADGE, SECTION_COLORS, STATUS_COLOR, formatCents } from "@/lib/ui";
import { vendorStats } from "@/lib/projects-view/catalog";
import { formatDate, telHref, todayIso, websiteHref } from "@/lib/projects-view/format";
import SectionHeader from "@/components/projects/SectionHeader";
import VendorDetailActions from "@/components/catalog/VendorDetailActions";
import QuoteStatusSelect from "@/components/catalog/QuoteStatusSelect";

export const dynamic = "force-dynamic";

const STATUS_LABEL = Object.fromEntries(ISSUE_STATUSES.map((s) => [s.value, s.label]));

export default async function VendorPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const [detail, allIssues] = await Promise.all([getVendor(id), listIssues()]);
  if (!detail) notFound();
  const { vendor, quotes, issues } = detail;
  // Quotes can be on issues this vendor isn't assigned to, so look titles up globally.
  const issueById = new Map(allIssues.map((i) => [i.id, i]));
  const stats = vendorStats(issues, quotes);
  const today = todayIso();

  return (
    <div className="space-y-6">
      <div>
        <Link href="/vendors" className="text-sm text-[var(--muted)] hover:text-[var(--accent)]">
          ← Contractors
        </Link>
        <div className="mt-2 flex flex-wrap items-start justify-between gap-4">
          <div>
            <div className="eyebrow mb-1">{vendor.trade || "Contractor"}</div>
            <h1 className="text-xl font-semibold">{vendor.name}</h1>
          </div>
          <VendorDetailActions vendor={vendor} />
        </div>
      </div>

      <div className="grid gap-6 md:grid-cols-3">
        <div className="space-y-4 rounded-xl border border-[var(--border)] bg-[var(--surface)] p-4 md:col-span-1">
          <Field label="Phone">
            {vendor.phone ? (
              <a href={telHref(vendor.phone)} className="text-[var(--accent)] hover:underline">
                {vendor.phone}
              </a>
            ) : (
              "—"
            )}
          </Field>
          <Field label="Email">
            {vendor.email ? (
              <a
                href={`mailto:${vendor.email}`}
                className="break-all text-[var(--accent)] hover:underline"
              >
                {vendor.email}
              </a>
            ) : (
              "—"
            )}
          </Field>
          <Field label="Website">
            {vendor.website ? (
              <a
                href={websiteHref(vendor.website)}
                target="_blank"
                rel="noopener noreferrer"
                className="break-all text-[var(--accent)] hover:underline"
              >
                {vendor.website} ↗
              </a>
            ) : (
              "—"
            )}
          </Field>
          <Field label="Notes">
            {vendor.notes ? <p className="whitespace-pre-wrap">{vendor.notes}</p> : "—"}
          </Field>
        </div>

        <div className="grid grid-cols-2 content-start gap-4 md:col-span-2">
          <div className="rounded-xl border border-[var(--border)] bg-[var(--surface)] px-4 py-3">
            <div className="eyebrow">Open issues</div>
            <div className="mt-1 text-2xl font-semibold tracking-tight">{stats.openIssues}</div>
          </div>
          <div className="rounded-xl border border-[var(--border)] bg-[var(--surface)] px-4 py-3">
            <div className="eyebrow">Accepted quotes</div>
            <div className="mt-1 text-2xl font-semibold tracking-tight">
              {formatCents(stats.acceptedCents)}
            </div>
          </div>
        </div>
      </div>

      <section className="overflow-hidden rounded-xl border border-[var(--border)] bg-[var(--surface)]">
        <SectionHeader
          color={SECTION_COLORS[3]}
          title="Quotes"
          count={quotes.length}
          countLabel={`${quotes.length} quote${quotes.length === 1 ? "" : "s"}`}
        />
        {quotes.length === 0 ? (
          <p className="px-4 py-4 text-sm text-[var(--muted)]">
            No quotes yet. Add one from an issue&apos;s page.
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-[var(--border)] text-left text-xs tracking-wide text-[var(--muted)] uppercase">
                  <th className="px-3 py-2">Issue</th>
                  <th className="px-1.5 py-2 text-right">Amount</th>
                  <th className="px-1.5 py-2">Status</th>
                  <th className="px-1.5 py-2">Notes</th>
                  <th className="px-1.5 py-2">Received</th>
                </tr>
              </thead>
              <tbody>
                {quotes.map((q) => {
                  const issue = issueById.get(q.issueId);
                  return (
                    <tr
                      key={q.id}
                      className="border-b border-[var(--border)] last:border-0 hover:bg-[var(--accent-soft)]/40"
                    >
                      <td className="px-3 py-2 align-middle">
                        <Link href={`/issues/${q.issueId}`} className="hover:text-[var(--accent)]">
                          {issue ? (
                            <>
                              <span className="mr-2 font-mono text-xs text-[var(--muted)]">
                                {issueKey(issue.key)}
                              </span>
                              <span className="font-medium">{issue.title}</span>
                            </>
                          ) : (
                            <span className="text-[var(--muted)]">View issue</span>
                          )}
                        </Link>
                      </td>
                      <td className="px-1.5 py-2 text-right align-middle whitespace-nowrap">
                        {formatCents(q.amountCents)}
                      </td>
                      <td className="px-1.5 py-2 align-middle">
                        <QuoteStatusSelect
                          key={`${q.id}-${q.status}`}
                          id={q.id}
                          status={q.status}
                        />
                      </td>
                      <td className="px-1.5 py-2 align-middle text-[var(--muted)]">
                        {q.notes || "—"}
                      </td>
                      <td className="px-1.5 py-2 align-middle whitespace-nowrap text-[var(--muted)]">
                        {formatDate(q.createdAt, today)}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <section className="overflow-hidden rounded-xl border border-[var(--border)] bg-[var(--surface)]">
        <SectionHeader
          color={SECTION_COLORS[1]}
          title="Linked issues"
          count={issues.length}
          countLabel={`${issues.length} linked issue${issues.length === 1 ? "" : "s"}`}
        />
        {issues.length === 0 ? (
          <p className="px-4 py-4 text-sm text-[var(--muted)]">
            Not assigned to anything yet. Set the contractor on an issue, or accept one of their
            quotes.
          </p>
        ) : (
          <ul className="divide-y divide-[var(--border)]">
            {issues.map((i) => (
              <li key={i.id} className="flex flex-wrap items-center gap-3 px-4 py-2.5 text-sm">
                <span
                  className={`rounded-full px-2 py-0.5 text-xs font-medium ${STATUS_COLOR[i.status]}`}
                >
                  {STATUS_LABEL[i.status]}
                </span>
                <Link
                  href={`/issues/${i.id}`}
                  className="font-mono text-xs text-[var(--muted)] hover:text-[var(--accent)]"
                >
                  {issueKey(i.key)}
                </Link>
                <Link
                  href={`/issues/${i.id}`}
                  className="min-w-0 flex-1 truncate font-medium hover:text-[var(--accent)]"
                >
                  {i.title}
                </Link>
                {i.blocked && (
                  <span
                    className={`rounded px-1.5 py-0.5 text-[10px] font-semibold tracking-wide uppercase ${BLOCKED_BADGE}`}
                  >
                    Blocked
                  </span>
                )}
                <span className="text-xs text-[var(--muted)]">
                  {formatCents(i.estCostCents)} est · {formatCents(i.actualCostCents)} actual
                </span>
                <span className="w-24 text-right text-xs text-[var(--muted)]">
                  {i.dueDate ? `Due ${formatDate(i.dueDate, today)}` : "—"}
                </span>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div>
      <div className="eyebrow mb-1">{label}</div>
      <div className="text-sm">{children}</div>
    </div>
  );
}
