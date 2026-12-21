import "server-only";
import { deviceOf } from "@/lib/device-of";
import { z } from "zod";
import { envelope, type ApiError, type Result } from "@/lib/tenshi";
import type { SessionData } from "@/lib/session/payload";
import { anyEnvelope, authed } from "./api";

const statusSchema = envelope(
  z.object({
    enabled: z.boolean(),
    required_by_role: z.boolean().nullish(),
    recovery_codes_left: z.number().nullish(),
  }),
);
const setupSchema = envelope(
  z.object({ otpauth_uri: z.string().min(1), secret: z.string().min(1) }),
);
const confirmSchema = envelope(z.object({ recovery_codes: z.array(z.string()) }));
const sessionsSchema = envelope(
  z.array(
    z.object({
      id: z.string(),
      method: z.string().nullish(),
      provider: z.string().nullish(),
      ip_address: z.string().nullish(),
      user_agent: z.string().nullish(),
      device: z.string().nullish(),
      started_at: z.string(),
      last_activity_at: z.string().nullish(),
      current: z.boolean().nullish(),
      active: z.boolean().nullish(),
    }),
  ),
);

export interface TwoFactorStatus {
  enabled: boolean;
  requiredByRole: boolean;
  recoveryCodesLeft: number;
}

export interface SessionRow {
  id: string;
  method: string;
  provider: string | null;
  ip: string;
  userAgent: string;
  startedAt: string;
  lastActivityAt: string;
  current: boolean;
}

/** `GET /auth/2fa/status`. */
export async function twoFactorStatus(
  session: SessionData,
): Promise<Result<TwoFactorStatus, ApiError>> {
  const result = await authed(session, "GET", "/auth/2fa/status", statusSchema);
  if (!result.ok) return result;
  const data = result.value.data;
  return {
    ok: true,
    value: {
      enabled: data.enabled,
      requiredByRole: data.required_by_role === true,
      recoveryCodesLeft: data.recovery_codes_left ?? 0,
    },
  };
}

/** `POST /auth/2fa/setup`: a secret that stays off until the first code confirms it. */
export async function startTwoFactor(
  session: SessionData,
): Promise<Result<{ uri: string; secret: string }, ApiError>> {
  const result = await authed(session, "POST", "/auth/2fa/setup", setupSchema, { body: {} });
  return result.ok
    ? { ok: true, value: { uri: result.value.data.otpauth_uri, secret: result.value.data.secret } }
    : result;
}

/** `POST /auth/2fa/confirm`: the first code turns 2FA on and returns the recovery codes, shown once. */
export async function confirmTwoFactor(
  session: SessionData,
  code: string,
): Promise<Result<readonly string[], ApiError>> {
  const result = await authed(session, "POST", "/auth/2fa/confirm", confirmSchema, {
    body: { code },
  });
  return result.ok ? { ok: true, value: result.value.data.recovery_codes } : result;
}

/** `POST /auth/2fa/disable`: needs the password and a valid code, so a stolen session cannot remove it. */
export async function disableTwoFactor(
  session: SessionData,
  input: { password: string; code: string },
): Promise<Result<unknown, ApiError>> {
  return authed(session, "POST", "/auth/2fa/disable", anyEnvelope, { body: input });
}

/** `GET /me/sessions`: the sessions of the user; the backend marks the current one. */
export async function listSessions(session: SessionData): Promise<Result<SessionRow[], ApiError>> {
  const result = await authed(session, "GET", "/me/sessions", sessionsSchema, {
    query: { size: 100 },
  });
  if (!result.ok) return result;
  return {
    ok: true,
    value: result.value.data
      .filter((row) => row.active !== false)
      .map((row) => ({
        id: row.id,
        method: row.method ?? "password",
        provider: row.provider ?? null,
        ip: row.ip_address ?? "",
        userAgent: deviceOf(row),
        startedAt: row.started_at,
        lastActivityAt: row.last_activity_at ?? row.started_at,
        current: row.current === true,
      })),
  };
}

/** `DELETE /me/sessions/{id}`. */
export async function closeSession(
  session: SessionData,
  id: string,
): Promise<Result<unknown, ApiError>> {
  return authed(session, "DELETE", `/me/sessions/${encodeURIComponent(id)}`, anyEnvelope);
}
