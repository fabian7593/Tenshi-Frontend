import "server-only";
import type { ApiError, Result } from "@/lib/tenshi";
import { createSessionData, type SessionData } from "@/lib/session/payload";
import { writeSessionCookie } from "@/lib/session/write";
import { enterOrganization } from "./organizations";
import { checkEntry } from "./site-access";

/**
 * Makes `organizationId` the company of the session: asks the backend for new tokens (the old ones are closed) and
 * replaces the session cookie. For actions only (they may write cookies). At the own domain of a company it enters only
 * the ones of that site (`other_site`): the switch is refused here, on the server, before anything changes.
 */
export async function enterCompany(
  session: SessionData,
  organizationId: string,
): Promise<Result<true, ApiError>> {
  const allowed = await checkEntry(session, organizationId);
  if (!allowed.ok) return allowed;
  const result = await enterOrganization(session, organizationId);
  if (!result.ok) return result;
  const next = createSessionData(result.value, Date.now(), session.locale);
  await writeSessionCookie({ ...next, created: session.created });
  return { ok: true, value: true };
}
