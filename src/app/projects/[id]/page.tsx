import ItemPage, { type ItemPageProps } from "@/components/issues/ItemPage";

export const dynamic = "force-dynamic";

export default function ProjectPage(props: ItemPageProps) {
  return <ItemPage {...props} section="projects" />;
}
