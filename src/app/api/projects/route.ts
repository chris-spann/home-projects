// POST /api/projects: create a whole project (tasks, subtasks, "waits on" links) in one call.
// Signed-in only (session cookie). The cookie is SameSite=Lax and we require a JSON body and a
// same-origin Origin header, so other sites can't trigger this from a signed-in browser.
import { revalidatePath } from "next/cache";
import { NextResponse, type NextRequest } from "next/server";
import { getCurrentUser } from "@/lib/auth/session";
import { projectImportSchema } from "@/lib/domain/schemas";
import { createProject, getProjectSlug } from "@/lib/repo";
import { itemHref } from "@/lib/routes";
import { describeError } from "@/lib/repo/action-support";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const fail = (status: number, error: string) => NextResponse.json({ error }, { status });

export async function POST(request: NextRequest) {
  const user = await getCurrentUser();
  if (!user) return fail(401, "Not signed in");
  if (!(request.headers.get("content-type") ?? "").includes("application/json")) {
    return fail(415, "Send JSON");
  }
  const origin = request.headers.get("origin");
  if (origin && origin !== request.nextUrl.origin) return fail(403, "Cross-site request");

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return fail(400, "Body isn't valid JSON");
  }
  const parsed = projectImportSchema.safeParse(body);
  if (!parsed.success) {
    const issue = parsed.error.issues[0];
    return fail(400, `${issue.path.join(".") || "body"}: ${issue.message}`);
  }
  try {
    const { project, tasks } = await createProject(parsed.data, user.id);
    const slug = await getProjectSlug(project.id);
    revalidatePath("/", "layout");
    return NextResponse.json(
      {
        project: { id: project.id, title: project.title, url: itemHref({ ...project, slug }) },
        tasks: tasks.map((x) => ({ id: x.id, title: x.title })),
      },
      { status: 201 },
    );
  } catch (err) {
    return fail(400, await describeError(err, "createProject"));
  }
}
