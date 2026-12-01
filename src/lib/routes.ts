import type { IssueType } from "@/lib/types";

/** Where an item's own page lives: projects under /projects/<slug> (their name, see
 *  `projectSlugs`), tasks and subtasks under /tasks/<id>. A project without a slug at hand falls
 *  back to its id; that URL redirects to the slug one. (Either section works for anything; the
 *  page redirects to the right one.) */
export function itemHref(
  item: { id: string; type: IssueType; slug?: string | null },
  query = "",
): string {
  if (item.type === "epic") return `/projects/${item.slug || item.id}${query}`;
  return `/tasks/${item.id}${query}`;
}

/** "Project Fairway" → "project-fairway". Accents are folded, "&" becomes "and", anything else
 *  that isn't a letter or digit becomes a single dash. May return "" (e.g. a title of emoji). */
export function slugify(title: string): string {
  return title
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/&/g, " and ")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 80)
    .replace(/-+$/, "");
}

/** Path segments under /projects that are real routes, so never a project's slug. */
const RESERVED = new Set(["new"]);
const UUID_LIKE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** True for an id-shaped path segment (/projects/<id> still works and redirects to the slug). */
export const looksLikeId = (segment: string) => UUID_LIKE.test(segment);

/**
 * A unique URL slug for every project, from its title. Projects whose titles slugify the same
 * (or to nothing, or to a reserved word) get their key appended: "kitchen-remodel-12".
 * Deterministic for a given set of projects; renaming a project changes its slug.
 */
export function projectSlugs(
  projects: readonly { id: string; key: number; title: string }[],
): Map<string, string> {
  const base = new Map(projects.map((p) => [p.id, slugify(p.title)]));
  const uses = new Map<string, number>();
  for (const s of base.values()) uses.set(s, (uses.get(s) ?? 0) + 1);

  const out = new Map<string, string>();
  const taken = new Set<string>();
  // Plain slugs first, so a suffixed one can never steal a plain one ("x-2" titled literally).
  for (const p of projects) {
    const s = base.get(p.id)!;
    if (s && uses.get(s) === 1 && !RESERVED.has(s) && !looksLikeId(s)) {
      out.set(p.id, s);
      taken.add(s);
    }
  }
  for (const p of projects) {
    if (out.has(p.id)) continue;
    let s = `${base.get(p.id) || "project"}-${p.key}`;
    if (taken.has(s)) s = p.id; // practically unreachable; the id always works
    out.set(p.id, s);
    taken.add(s);
  }
  return out;
}
