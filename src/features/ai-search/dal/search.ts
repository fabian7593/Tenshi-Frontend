import "server-only";
import { z } from "zod";
import { envelope, ok, tenshi } from "@/lib/tenshi";
import type { ApiError, Result } from "@/lib/tenshi";
import type { SessionData } from "@/lib/session/payload";
import { plainLine, ROWS, type Found } from "../rules";

const foundWire = z.object({
  sources: z.array(
    z.object({
      document_id: z.number(),
      source: z.string(),
      title: z.string().nullish(),
      excerpt: z.string(),
    }),
  ),
  conversations: z.array(
    z.object({
      conversation_id: z.string(),
      title: z.string(),
      excerpt: z.string(),
      owner: z.object({ name: z.string() }).nullish(),
    }),
  ),
});

/**
 * `GET /ai/search`: the sources and the conversations about [question] that this person may open. The backend decides which
 * ones; nothing is charged. [signal] stops it when the person goes on writing.
 */
export async function searchByMeaning(
  session: SessionData,
  question: string,
  signal: AbortSignal,
): Promise<Result<Found, ApiError>> {
  const result = await tenshi().request({
    path: "/ai/search",
    accessToken: session.at,
    query: { q: question, limit: ROWS },
    signal,
    schema: envelope(foundWire),
  });
  if (!result.ok) return result;
  const { sources, conversations } = result.value.data;
  return ok({
    sources: sources.map((item) => ({
      id: item.document_id,
      name: nameOf(item.title, item.source),
      text: plainLine(item.excerpt),
    })),
    conversations: conversations.map((item) => ({
      id: item.conversation_id,
      title: item.title,
      text: plainLine(item.excerpt),
      sharedBy: item.owner?.name ?? null,
    })),
  });
}

const nameOf = (title: string | null | undefined, source: string): string =>
  title === null || title === undefined || title.trim() === "" ? source : title;
