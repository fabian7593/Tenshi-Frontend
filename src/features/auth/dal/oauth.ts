import "server-only";
import { z } from "zod";
import { envelope, tenshi, type ApiError, type Result } from "@/lib/tenshi";
import type { OAuthProvider } from "@/lib/config/schema";
import type { SignInOutcome } from "./sign-in";

const redirectSchema = z.object({ redirect: z.string() });
const tokensSchema = z.object({
  access_token: z.string().min(1),
  refresh_token: z.string().min(1),
});
const challengeSchema = z.object({
  two_factor_required: z.literal(true),
  challenge: z.string().min(1),
});
const exchangeSchema = envelope(z.union([challengeSchema, tokensSchema]));

/** `GET /auth/oauth/{provider}/start`: the backend answers 302 to the page of the provider; this returns its address. */
export async function oauthStart(
  provider: OAuthProvider,
  clientIp: string | undefined,
): Promise<Result<string, ApiError>> {
  const result = await tenshi().request({
    path: `/auth/oauth/${provider}/start`,
    redirect: "manual",
    clientIp,
    schema: redirectSchema,
  });
  return result.ok ? { ok: true, value: result.value.redirect } : result;
}

/** `POST /auth/oauth/exchange`: the one-time code of the callback becomes the tokens (or the 2FA challenge). */
export async function oauthExchange(
  code: string,
  clientIp: string | undefined,
): Promise<Result<SignInOutcome, ApiError>> {
  const result = await tenshi().request({
    method: "POST",
    path: "/auth/oauth/exchange",
    body: { code },
    clientIp,
    schema: exchangeSchema,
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
