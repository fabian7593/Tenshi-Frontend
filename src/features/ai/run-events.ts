import "server-only";
import { errorViewOf, type ErrorView } from "@/lib/api-error";
import { can, hasModule } from "@/lib/session";
import { requireContext } from "@/features/auth/server";
import { RUN_ID } from "./agents-rules";
import { openRunEvents } from "./dal/agents";

/**
 * `GET /ai/runs/<id>/events?after=<step>` of the web: the progress of a run goes through the web, so the token never
 * reaches the browser. The events of the backend (`step`, then `pause`, `done` or `error`) are passed on as they come;
 * the screen opens it again with the last step it saw when the connection drops, and nothing is repeated.
 */

const refused = (status: number, view: ErrorView) =>
  Response.json({ view }, { status, headers: { "cache-control": "no-store" } });

export async function handleRunEvents(request: Request, id: string): Promise<Response> {
  const { session, context } = await requireContext();
  if (!hasModule(context, "ai") || !can(context, "ai.get_by_id")) {
    return refused(403, { kind: "forbidden" });
  }
  if (!RUN_ID.test(id)) return refused(404, { kind: "notFound" });
  const raw = new URL(request.url).searchParams.get("after");
  const after = raw !== null && /^\d{1,6}$/.test(raw) ? Number(raw) : null;
  const result = await openRunEvents(session, id, after, request.signal);
  if (!result.ok) {
    const status = result.error.kind === "http" ? result.error.status : 503;
    return refused(status, errorViewOf(result.error));
  }
  return new Response(result.value, {
    headers: {
      "content-type": "text/event-stream; charset=utf-8",
      "cache-control": "no-cache, no-store, no-transform",
      "x-accel-buffering": "no",
    },
  });
}
