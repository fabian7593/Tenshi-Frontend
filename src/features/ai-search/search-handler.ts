import "server-only";
import { z } from "zod";
import { loadSessionContext } from "@/features/auth/server";
import { guardSameSite } from "@/features/site/server";
import { readSession } from "@/lib/session/server";
import { mayReadSources, maySearch } from "./access";
import { searchByMeaning } from "./dal/search";
import { QUESTION_MAX } from "./rules";

const asked = z.object({ question: z.string().trim().min(1).max(QUESTION_MAX) });

const empty = (status: number) => new Response(null, { status });

/**
 * `POST /ai/search`: what Ctrl+K finds while somebody writes. A route and not a server action, because the browser runs the
 * actions one after another and cannot stop one: the search of "ship" would wait for the one of "shi". What is written goes
 * in the body, so it stays out of the addresses and of their logs. The token never reaches the browser.
 */
export async function handleSearch(request: Request): Promise<Response> {
  const refused = await guardSameSite(request);
  if (refused !== null) return refused;
  const session = await readSession();
  if (session === null) return empty(401);
  const context = await loadSessionContext(session);
  if (!context.ok) return empty(503);
  if (!maySearch(context.value)) return empty(404);
  const parsed = asked.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return empty(400);
  const found = await searchByMeaning(session, parsed.data.question, request.signal);
  // The screens are there anyway: the browser only needs to know that this did not work, and if it was for going too fast
  if (!found.ok) return empty(found.error.kind === "http" ? found.error.status : 503);
  return Response.json(
    { ...found.value, sources: mayReadSources(context.value) ? found.value.sources : [] },
    { headers: { "cache-control": "private, no-store" } },
  );
}
