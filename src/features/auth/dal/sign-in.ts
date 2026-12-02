import "server-only";
import { z } from "zod";
import { envelope, tenshi, type ApiError, type Result } from "@/lib/tenshi";
import type { Tokens } from "@/lib/session/payload";

const tokensSchema = z.object({
  access_token: z.string().min(1),
  refresh_token: z.string().min(1),
});
const challengeSchema = z.object({
  two_factor_required: z.literal(true),
  challenge: z.string().min(1),
});
const loginSchema = envelope(z.union([challengeSchema, tokensSchema]));
const tokensEnvelope = envelope(tokensSchema);

export type { ApiError };

export type SignInOutcome =
  { step: "tokens"; tokens: Tokens } | { step: "two_factor"; challenge: string };

/**
 * `POST /auth/login`. The password goes in the body and nowhere else; it is never stored or logged. Either the
 * tokens come back, or (2FA on) a challenge that `verifyTwoFactor` completes.
 */
export async function signIn(
  input: { email: string; password: string },
  clientIp: string | undefined,
): Promise<Result<SignInOutcome, ApiError>> {
  const result = await tenshi().request({
    method: "POST",
    path: "/auth/login",
    body: { email: input.email, password: input.password },
    clientIp,
    schema: loginSchema,
  });
  if (!result.ok) return result;
  const data = result.value.data;
  if ("challenge" in data)
    return { ok: true, value: { step: "two_factor", challenge: data.challenge } };
  return {
    ok: true,
    value: {
      step: "tokens",
      tokens: { accessToken: data.access_token, refreshToken: data.refresh_token },
    },
  };
}

/** `POST /auth/2fa/verify`: the challenge of the password step plus the code (authenticator or recovery code). */
export async function verifyTwoFactor(
  input: { challenge: string; code: string },
  clientIp: string | undefined,
): Promise<Result<Tokens, ApiError>> {
  const result = await tenshi().request({
    method: "POST",
    path: "/auth/2fa/verify",
    body: { challenge: input.challenge, code: input.code },
    clientIp,
    schema: tokensEnvelope,
  });
  if (!result.ok) return result;
  return {
    ok: true,
    value: {
      accessToken: result.value.data.access_token,
      refreshToken: result.value.data.refresh_token,
    },
  };
}

/** The message the backend gave in `info` of an error answer (for example a wrong 2FA code), or null. */
export function backendInfo(error: ApiError): string | null {
  if (error.kind !== "http") return null;
  const parsed = z.object({ info: z.string().min(1).max(300) }).safeParse(error.body);
  return parsed.success ? parsed.data.info : null;
}
