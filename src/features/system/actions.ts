"use server";

import { revalidatePath } from "next/cache";
import { requireContext } from "@/features/auth/server";
import { can } from "@/lib/session";
import { clearCachePart } from "./dal/cache";

const PART_NAME = /^[a-z][a-z0-9_]{0,59}$/;

/** "Clear" one part of the cache (needs `cache.clear`); the page shows the new numbers at once. */
export async function clearCacheAction(
  name: string,
): Promise<{ ok: true } | { ok: false; error: "forbidden" | "notFound" | "unavailable" }> {
  const access = await requireContext();
  if (!can(access.context, "cache.clear")) return { ok: false, error: "forbidden" };
  if (typeof name !== "string" || !PART_NAME.test(name)) return { ok: false, error: "notFound" };
  const result = await clearCachePart(access.session, name);
  if (!result.ok) {
    if (result.error.kind === "http" && result.error.status === 403)
      return { ok: false, error: "forbidden" };
    if (result.error.kind === "http" && result.error.status === 404)
      return { ok: false, error: "notFound" };
    return { ok: false, error: "unavailable" };
  }
  revalidatePath("/platform/cache");
  return { ok: true };
}
