import "server-only";
import type { ApiError, Result } from "@/lib/tenshi";
import { createSessionData, type SessionData } from "@/lib/session/payload";
import { writeSessionCookie } from "@/lib/session/write";
import { enterOrganization } from "./organizations";

/**
 * Makes `organizationId` the company of the session: asks the backend for new tokens (the old ones are closed) and
 * replaces the session cookie. For actions only (they may write cookies).
 */
export async function enterCompany(
  session: SessionData,
  organizationId: string,
): Promise<Result<true, ApiError>> {
  const result = await enterOrganization(session, organizationId);
  if (!result.ok) return result;
  const next = createSessionData(result.value, Date.now(), session.locale);
  await writeSessionCookie({ ...next, created: session.created });
  return { ok: true, value: true };
}
