// POST /api/issues/<id>/chat: ask Claude about an issue page. Saves the question (with any photos
// attached from the issue) to the issue's shared thread, then streams Claude's reply back as
// newline-delimited JSON events and saves it when done (see ChatEvent). Signed-in only,
// same-origin JSON, like POST /api/projects.
import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { getCurrentUser } from "@/lib/auth/session";
import { MAX_QUESTION, MAX_QUESTION_PHOTOS } from "@/lib/repo";
import { describeError } from "@/lib/repo/action-support";
import { askClaude, type PendingAnswer } from "@/lib/ai/answer";
import { Anthropic, ClaudeNotConfiguredError, isTransientClaudeError } from "@/lib/ai/claude";
import type { ChatEvent } from "@/lib/ai/events";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** Stop and keep what's written by now, safely inside the server's 60-second limit. */
const REPLY_DEADLINE_MS = 50_000;
/** Keep proxies from giving up on a quiet connection while Claude thinks or searches. */
const PING_EVERY_MS = 5_000;

const bodySchema = z.object({
  question: z.string().trim().min(1).max(MAX_QUESTION),
  photoIds: z.array(z.uuid()).max(MAX_QUESTION_PHOTOS).default([]),
});

const fail = (status: number, error: string) => NextResponse.json({ error }, { status });

export async function POST(request: NextRequest, ctx: RouteContext<"/api/issues/[id]/chat">) {
  const user = await getCurrentUser();
  if (!user) return fail(401, "Not signed in");
  if (!(request.headers.get("content-type") ?? "").includes("application/json")) {
    return fail(415, "Send JSON");
  }
  const origin = request.headers.get("origin");
  if (origin && origin !== request.nextUrl.origin) return fail(403, "Cross-site request");
  if (!process.env.ANTHROPIC_API_KEY) return fail(503, new ClaudeNotConfiguredError().message);

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return fail(400, "Body isn't valid JSON");
  }
  const parsed = bodySchema.safeParse(body);
  if (!parsed.success) return fail(400, "Write a question (up to 8,000 characters)");

  const { id } = await ctx.params;
  let pending: PendingAnswer | null;
  try {
    pending = await askClaude({
      issueId: id,
      userId: user.id,
      question: parsed.data.question,
      photoIds: parsed.data.photoIds,
    });
  } catch (err) {
    return fail(400, await describeError(err, "askClaude"));
  }
  if (!pending) return fail(404, "Task not found");
  const { question, answer } = pending;

  const encoder = new TextEncoder();
  const stream = new ReadableStream<Uint8Array>({
    async start(controller) {
      let open = true;
      const send = (e: ChatEvent) => {
        if (!open) return;
        try {
          controller.enqueue(encoder.encode(JSON.stringify(e) + "\n"));
        } catch {
          open = false; // the browser went away; keep going so the reply is still saved
        }
      };
      const ping = setInterval(() => send({ type: "ping" }), PING_EVERY_MS);
      const deadline = new AbortController();
      const timer = setTimeout(() => deadline.abort(), REPLY_DEADLINE_MS);

      send({ type: "question", message: question });
      try {
        const saved = await answer({ signal: deadline.signal, onEvent: send });
        send({ type: "reply", message: saved });
      } catch (err) {
        console.error("Ask Claude failed", { issueId: id, err });
        send({ type: "error", error: errorText(err) });
      } finally {
        clearInterval(ping);
        clearTimeout(timer);
        if (open) {
          try {
            controller.close();
          } catch {
            // already closed by the browser
          }
        }
      }
    },
  });

  return new Response(stream, {
    headers: {
      "content-type": "application/x-ndjson; charset=utf-8",
      "cache-control": "no-store",
      "x-accel-buffering": "no",
    },
  });
}

function errorText(err: unknown): string {
  if (err instanceof ClaudeNotConfiguredError) return err.message;
  if (err instanceof Anthropic.APIUserAbortError) {
    return "Claude took too long to answer. Try again, or ask something narrower.";
  }
  if (isTransientClaudeError(err)) {
    return "Claude is busy or unreachable right now. Try again in a minute.";
  }
  if (err instanceof Anthropic.AuthenticationError) {
    return "The server's Claude API key was rejected.";
  }
  if (err instanceof Anthropic.BadRequestError) return "Claude couldn't read this request.";
  return "Something went wrong asking Claude.";
}
