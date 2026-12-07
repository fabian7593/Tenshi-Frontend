import "server-only";
import { z } from "zod";
import { reasonOfError } from "@/lib/api-error";
import { envelope, tenshi } from "@/lib/tenshi";
import { isCompanyEndReason } from "@/lib/session/payload";
import type { RefreshFunction, RefreshOutcome } from "@/lib/session/renew";

const tokensSchema = envelope(
  z.object({ access_token: z.string().min(1), refresh_token: z.string().min(1).nullish() }),
);

/** Statuses with which the backend says that the refresh token is no longer good. */
const REJECTED = new Set([400, 401, 403]);

/**
 * `POST /auth/refresh_token` (the token travels in the body, never in a URL). A refusal ends the session, and says why
 * when the platform suspended or closed the company the person was in; an answer that does not come keeps it.
 */
export const refreshTokens: RefreshFunction = async (
  refreshToken,
  context,
): Promise<RefreshOutcome> => {
  const result = await tenshi().request({
    method: "POST",
    path: "/auth/refresh_token",
    body: { refresh_token: refreshToken },
    clientIp: context.clientIp,
    schema: tokensSchema,
  });
  if (result.ok) {
    return {
      kind: "ok",
      accessToken: result.value.data.access_token,
      // Backend 2.0 (or 2.1 with ROTATE=false) does not rotate: the answer has no refresh token and the current one stays
      refreshToken: result.value.data.refresh_token ?? refreshToken,
    };
  }
  const { error } = result;
  if (error.kind !== "http" || !REJECTED.has(error.status)) return { kind: "unavailable" };
  // A wrong API key of the web is a setup error of the operator: it must not sign everybody out
  if (error.message !== null && /api[ -]?key/i.test(error.message)) return { kind: "unavailable" };
  const reason = reasonOfError(error);
  return isCompanyEndReason(reason) ? { kind: "rejected", reason } : { kind: "rejected" };
};
