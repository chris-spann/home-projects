import Link from "next/link";
import { listIssues, listRooms, listUsers, listVendors } from "@/lib/repo";
import { ISSUE_TYPES, type IssueType } from "@/lib/types";
import { childTypeFor } from "@/lib/issues-view/form";
import IssueForm from "@/components/issues/IssueForm";
import { typeLabel } from "@/components/issues/bits";
import { itemHref } from "@/lib/routes";

export const dynamic = "force-dynamic";

const first = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v);

export default async function NewIssuePage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const sp = await searchParams;
  const [issues, rooms, vendors, users] = await Promise.all([
    listIssues(),
    listRooms(),
    listVendors(),
    listUsers(),
  ]);

  const parent = issues.find((i) => i.id === first(sp.parent));
  const typeParam = first(sp.type);
  const requested = ISSUE_TYPES.some((t) => t.value === typeParam)
    ? (typeParam as IssueType)
    : undefined;
  // "+ Add" under a parent implies the child type; an explicit ?type= wins.
  const type = requested ?? (parent ? (childTypeFor(parent.type) ?? undefined) : undefined);

  return (
    <div>
      {parent && (
        <nav className="mb-2 text-xs text-[var(--muted)]">
          <Link href={itemHref(parent)} className="hover:text-[var(--accent)]">
            {parent.title}
          </Link>{" "}
          /
        </nav>
      )}
      <h1 className="mb-6 text-xl font-semibold">
        New {type ? typeLabel(type).toLowerCase() : "task"}
      </h1>
      <IssueForm
        defaults={{ type, parentId: parent?.id }}
        parents={issues.map(({ id, key, type, title }) => ({ id, key, type, title }))}
        rooms={rooms}
        vendors={vendors}
        users={users}
      />
    </div>
  );
}
