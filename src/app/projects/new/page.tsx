import NewItemPage from "@/app/tasks/new/page";

export const dynamic = "force-dynamic";

/** The same form as /tasks/new, starting as a project. */
export default async function NewProjectPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const sp = await searchParams;
  return NewItemPage({ searchParams: Promise.resolve({ ...sp, type: "epic" }) });
}
