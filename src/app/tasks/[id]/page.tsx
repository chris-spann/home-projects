import ItemPage, { type ItemPageProps } from "@/components/issues/ItemPage";

export const dynamic = "force-dynamic";

export default function TaskPage(props: ItemPageProps) {
  return <ItemPage {...props} section="tasks" />;
}
