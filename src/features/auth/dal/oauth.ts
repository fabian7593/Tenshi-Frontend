import "server-only";
import { z } from "zod";
import { envelope, tenshi, type ApiError, type Result } from "@/lib/tenshi";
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

/**
 * `GET /auth/oauth/{provider}/start?client_state=`: the backend answers 302 to the page of the provider; this returns
 * its address. The `client_state` ties the login to the browser that began it.
 */
export async function oauthStart(
  provider: string,
  clientState: string,
  clientIp: string | undefined,
): Promise<Result<string, ApiError>> {
  const result = await tenshi().request({
    path: `/auth/oauth/${encodeURIComponent(provider)}/start`,
    query: { client_state: clientState },
    redirect: "manual",
    clientIp,
    schema: redirectSchema,
  });
  return result.ok ? { ok: true, value: result.value.redirect } : result;
}

const confirmSchema = envelope(z.object({ provider: z.string().min(1) }));

/**
 * `POST /auth/oauth/link/confirm`: links the provider of the code the callback brought, when this session is the one
 * that started the link (another session is a 403 `link_session_mismatch`). Returns the name of the provider.
 */
export async function oauthConfirmLink(
  accessToken: string,
  code: string,
): Promise<Result<string, ApiError>> {
  const result = await tenshi().request({
    method: "POST",
    path: "/auth/oauth/link/confirm",
    accessToken,
    body: { code },
    schema: confirmSchema,
  });
  return result.ok ? { ok: true, value: result.value.data.provider } : result;
}

/**
 * `POST /auth/oauth/exchange`: the one-time code of the callback becomes the tokens (or the 2FA challenge). The same
 * `client_state` of the start must come with it: another one is a 401 like a wrong code.
 */
export async function oauthExchange(
  code: string,
  clientState: string,
  clientIp: string | undefined,
): Promise<Result<SignInOutcome, ApiError>> {
  const result = await tenshi().request({
    method: "POST",
    path: "/auth/oauth/exchange",
    body: { code, client_state: clientState },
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
