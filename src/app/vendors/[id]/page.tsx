import Link from "next/link";
import { notFound } from "next/navigation";
import { requireUser } from "@/lib/auth/session";
import { getVendor, listIssues, listReviews, listVendorNotes } from "@/lib/repo";
import NotesSection from "@/components/issues/NotesSection";
import { summarize } from "@/lib/repo/reviews";
import ReviewsSection from "@/components/catalog/ReviewsSection";
import Stars from "@/components/ui/Stars";
import { CONTACT_METHODS, ISSUE_STATUSES, type Vendor } from "@/lib/types";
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
  const [me, detail, allIssues, reviews, notes] = await Promise.all([
    requireUser(),
    getVendor(id),
    listIssues(),
    listReviews(id),
    listVendorNotes(id),
  ]);
  if (!detail) notFound();
  const { vendor, quotes, issues } = detail;
  const rating = summarize(reviews).get(vendor.id) ?? { average: null, count: 0 };
  // Reviews can point at any task; this contractor's own come first.
  const mine = new Set(issues.map((i) => i.id));
  const reviewTasks = [
    ...issues,
    ...allIssues.filter((i) => !mine.has(i.id) && i.type !== "epic"),
  ].map(({ id: taskId, title }) => ({ id: taskId, title }));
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
          <Field label="Preferred contact">
            <PreferredContact vendor={vendor} />
          </Field>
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
          <Field label="Contractor's notes">
            {vendor.notes ? <p className="whitespace-pre-wrap">{vendor.notes}</p> : "—"}
          </Field>
        </div>

        <div className="grid grid-cols-2 content-start gap-4 md:col-span-2 lg:grid-cols-3">
          <a
            href="#reviews"
            className="col-span-2 rounded-xl border border-[var(--border)] bg-[var(--surface)] px-4 py-3 hover:border-[var(--accent)] lg:col-span-1"
          >
            <div className="eyebrow">Rating</div>
            {rating.count > 0 ? (
              <div className="mt-1 flex items-center gap-2">
                <span className="text-2xl font-semibold tracking-tight">
                  {rating.average?.toFixed(1)}
                </span>
                <Stars value={rating.average ?? 0} />
                <span className="text-xs text-[var(--muted)]">({rating.count})</span>
              </div>
            ) : (
              <div className="mt-1 text-sm text-[var(--muted)]">Not rated yet</div>
            )}
          </a>
          <div className="rounded-xl border border-[var(--border)] bg-[var(--surface)] px-4 py-3">
            <div className="eyebrow">Open tasks</div>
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

      <div id="reviews" className="scroll-mt-24">
        <ReviewsSection
          vendorId={vendor.id}
          vendorName={vendor.name}
          reviews={reviews}
          summary={rating}
          tasks={reviewTasks}
          meId={me.id}
        />
      </div>

      <NotesSection vendorId={vendor.id} notes={notes} meId={me.id} meName={me.name} />

      <section className="overflow-hidden rounded-xl border border-[var(--border)] bg-[var(--surface)]">
        <SectionHeader
          color={SECTION_COLORS[3]}
          title="Quotes"
          count={quotes.length}
          countLabel={`${quotes.length} quote${quotes.length === 1 ? "" : "s"}`}
        />
        {quotes.length === 0 ? (
          <p className="px-4 py-4 text-sm text-[var(--muted)]">
            No quotes yet. Add one from a task&apos;s page.
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-[var(--border)] text-left text-xs tracking-wide text-[var(--muted)] uppercase">
                  <th className="px-3 py-2">Task</th>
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
                              <span className="font-medium">{issue.title}</span>
                            </>
                          ) : (
                            <span className="text-[var(--muted)]">View task</span>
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
          title="Linked tasks"
          count={issues.length}
          countLabel={`${issues.length} linked task${issues.length === 1 ? "" : "s"}`}
        />
        {issues.length === 0 ? (
          <p className="px-4 py-4 text-sm text-[var(--muted)]">
            Not on anything yet. Assign them to a task, set them as its contractor, or accept one of
            their quotes.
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

/** The preferred method as a one-tap button, or a nudge if the detail it needs is missing. */
function PreferredContact({ vendor }: { vendor: Vendor }) {
  const m = vendor.preferredContact;
  if (!m) return <span className="text-[var(--muted)]">No preference</span>;
  const label = CONTACT_METHODS.find((c) => c.value === m)!.label;
  const href =
    m === "call" && vendor.phone
      ? telHref(vendor.phone)
      : m === "text" && vendor.phone
        ? `sms:${vendor.phone.replace(/[^\d+]/g, "")}`
        : m === "email" && vendor.email
          ? `mailto:${vendor.email}`
          : m === "website" && vendor.website
            ? websiteHref(vendor.website)
            : null;
  if (!href)
    return (
      <span>
        {label}{" "}
        <span className="text-xs text-[var(--muted)]">
          (no {m === "email" ? "email" : m === "website" ? "website" : "phone number"} saved)
        </span>
      </span>
    );
  return (
    <a
      href={href}
      {...(m === "website" ? { target: "_blank", rel: "noopener noreferrer" } : {})}
      className="inline-flex items-center gap-1.5 rounded-lg bg-[var(--accent)] px-3 py-1.5 text-sm font-medium text-white hover:opacity-90"
    >
      {m === "call" || m === "text"
        ? `${label} ${vendor.phone}`
        : m === "email"
          ? "Send an email"
          : "Visit website ↗"}
    </a>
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
