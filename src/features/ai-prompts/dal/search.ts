import "server-only";
import { z } from "zod";
import type { SessionData } from "@/lib/session/payload";
import { envelope, ok, tenshi } from "@/lib/tenshi";
import type { ApiError, Result } from "@/lib/tenshi";
import { engineOf, type SearchView } from "../search-rules";

/** The index of the search by meaning (backend module `embeddings`), only for the platform. */

const statusWire = z.object({
  provider: z.string(),
  model: z.string(),
  reindex: z
    .object({
      status: z.string(),
      total: z.number(),
      done: z.number(),
      started_date: z.string().nullish(),
      finished_date: z.string().nullish(),
    })
    .nullish(),
  vectors: z.number(),
});

const STATES: Readonly<Record<string, SearchView["state"]>> = {
  active: "ready",
  indexing: "rebuilding",
  failed: "failed",
};

/** `GET /embeddings/status`. */
export async function getSearch(session: SessionData): Promise<Result<SearchView, ApiError>> {
  const result = await tenshi().request({
    path: "/embeddings/status",
    accessToken: session.at,
    schema: envelope(statusWire),
  });
  if (!result.ok) return result;
  const { provider, model, reindex, vectors } = result.value.data;
  return ok({
    engine: engineOf(provider),
    model,
    state: STATES[reindex?.status ?? ""] ?? "never",
    total: reindex?.total ?? 0,
    done: reindex?.done ?? 0,
    vectors,
    startedAt: reindex?.started_date ?? null,
    finishedAt: reindex?.finished_date ?? null,
    readAt: new Date().toISOString(),
  });
}

/** `POST /embeddings/reindex`: a job of the queue does it. `false`: one was running already. */
export async function rebuildSearch(session: SessionData): Promise<Result<boolean, ApiError>> {
  const result = await tenshi().request({
    method: "POST",
    path: "/embeddings/reindex",
    accessToken: session.at,
  });
  if (result.ok) return ok(true);
  return result.error.kind === "http" && result.error.status === 409 ? ok(false) : result;
}
