import "server-only";
import { z } from "zod";
import { envelope, tenshi, type ApiError, type Result } from "@/lib/tenshi";
import type { SessionData } from "@/lib/session/payload";

const statsWire = z.object({
  driver: z.string(),
  namespaces: z.array(
    z.object({
      namespace: z.string(),
      hits: z.number(),
      misses: z.number(),
      hit_rate: z.number().nullish(),
    }),
  ),
});

/** What the cache holds, part by part. */
export interface CacheState {
  /** "memory" (this server) or "redis" (shared by every server). */
  driver: string;
  parts: { name: string; hits: number; misses: number; hitRate: number }[];
}

/** `GET /cache/stats`. */
export async function loadCache(session: SessionData): Promise<Result<CacheState, ApiError>> {
  const result = await tenshi().request({
    path: "/cache/stats",
    accessToken: session.at,
    schema: envelope(statsWire),
  });
  if (!result.ok) return result;
  return {
    ok: true,
    value: {
      driver: result.value.data.driver,
      parts: result.value.data.namespaces
        .map((part) => ({
          name: part.namespace,
          hits: part.hits,
          misses: part.misses,
          hitRate: part.hit_rate ?? 0,
        }))
        .sort((a, b) => a.name.localeCompare(b.name)),
    },
  };
}

/** `DELETE /cache/namespaces/:name`: empties one part (audited). */
export async function clearCachePart(
  session: SessionData,
  name: string,
): Promise<Result<unknown, ApiError>> {
  return tenshi().request({
    method: "DELETE",
    path: `/cache/namespaces/${encodeURIComponent(name)}`,
    accessToken: session.at,
    schema: envelope(z.unknown()),
  });
}
