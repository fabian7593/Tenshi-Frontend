import "server-only";
import { z } from "zod";
import { envelope, type ApiError, type Result } from "@/lib/tenshi";
import type { SessionData } from "@/lib/session/payload";
import { anyEnvelope, authed } from "./api";

const consentsSchema = envelope(
  z.array(
    z.object({
      type: z.string(),
      version: z.string().nullish(),
      granted_at: z.string().nullish(),
      revoked_at: z.string().nullish(),
      active: z.boolean(),
    }),
  ),
);
const identitiesSchema = envelope(
  z.array(
    z.object({
      provider: z.string(),
      email: z.string().nullish(),
      last_login_at: z.string().nullish(),
    }),
  ),
);
const linkSchema = envelope(z.object({ authorization_url: z.string().min(1) }));

export interface Consent {
  type: string;
  active: boolean;
  grantedAt: string | null;
}

/** `GET /privacy/consents`: the history; the newest row of each type says whether it is active. */
export async function listConsents(session: SessionData): Promise<Result<Consent[], ApiError>> {
  const result = await authed(session, "GET", "/privacy/consents", consentsSchema);
  if (!result.ok) return result;
  const byType = new Map<string, Consent>();
  for (const row of result.value.data) {
    const previous = byType.get(row.type);
    const when = row.granted_at ?? null;
    if (previous === undefined || (when ?? "") >= (previous.grantedAt ?? "")) {
      byType.set(row.type, { type: row.type, active: row.active, grantedAt: when });
    }
  }
  return { ok: true, value: [...byType.values()] };
}

/** `POST /privacy/consents` to grant, `DELETE /privacy/consents/{type}` to revoke. */
export async function setConsent(
  session: SessionData,
  input: { type: string; version: string; granted: boolean },
): Promise<Result<unknown, ApiError>> {
  if (input.granted) {
    return authed(session, "POST", "/privacy/consents", anyEnvelope, {
      body: { type: input.type, version: input.version },
    });
  }
  return authed(
    session,
    "DELETE",
    `/privacy/consents/${encodeURIComponent(input.type)}`,
    anyEnvelope,
  );
}

/** `GET /privacy/export`: everything the application keeps about the user (the route handler streams it). */
export async function exportData(session: SessionData): Promise<Result<unknown, ApiError>> {
  return authed(session, "GET", "/privacy/export", anyEnvelope);
}

/** `DELETE /privacy/account`: the password, or the 2FA code, confirms it is the owner. */
export async function deleteAccount(
  session: SessionData,
  proof: { password?: string; code?: string },
): Promise<Result<unknown, ApiError>> {
  return authed(session, "DELETE", "/privacy/account", anyEnvelope, { body: proof });
}

/** `GET /auth/oauth/identities`: the providers linked to the account. */
export async function listIdentities(
  session: SessionData,
): Promise<Result<{ provider: string; email: string }[], ApiError>> {
  const result = await authed(session, "GET", "/auth/oauth/identities", identitiesSchema);
  return result.ok
    ? {
        ok: true,
        value: result.value.data.map((item) => ({
          provider: item.provider,
          email: item.email ?? "",
        })),
      }
    : result;
}

/** `POST /auth/oauth/{provider}/link`: the address the browser opens to link a provider. */
export async function linkIdentity(
  session: SessionData,
  provider: string,
): Promise<Result<string, ApiError>> {
  const result = await authed(
    session,
    "POST",
    `/auth/oauth/${encodeURIComponent(provider)}/link`,
    linkSchema,
    {
      body: {},
    },
  );
  return result.ok ? { ok: true, value: result.value.data.authorization_url } : result;
}

/** `DELETE /auth/oauth/{provider}`: unlinks a provider. */
export async function unlinkIdentity(
  session: SessionData,
  provider: string,
): Promise<Result<unknown, ApiError>> {
  return authed(session, "DELETE", `/auth/oauth/${encodeURIComponent(provider)}`, anyEnvelope);
}
