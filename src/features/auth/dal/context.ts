import "server-only";
import { languageHeader } from "@/lib/i18n/backend-language";
import { envelope, tenshi, type ApiError, type Result } from "@/lib/tenshi";
import { contextFromWire, meContextSchema, type SessionContext } from "@/lib/session/context";
import type { SessionData } from "@/lib/session/payload";

/**
 * `GET /me/context` (Tenshi 2.1): who the user is, what the user can do, which modules are on. Use `loadSessionContext` of
 * `site-access.ts`, which also judges the address of the request; this is only the answer of the backend.
 */
export async function fetchSessionContext(
  session: SessionData,
): Promise<Result<SessionContext, ApiError>> {
  const result = await tenshi().request({
    path: "/me/context",
    accessToken: session.at,
    // The names of the role and of the chosen plan come in the language of the page
    headers: await languageHeader(),
    schema: envelope(meContextSchema),
  });
  if (!result.ok) return result;
  return { ok: true, value: contextFromWire(result.value.data) };
}
