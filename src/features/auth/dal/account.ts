import "server-only";
import { z } from "zod";
import { envelope, tenshi, type ApiError, type Result } from "@/lib/tenshi";
import type { PlanIntent } from "@/lib/session/plan-intent";
import { TOKEN_PATTERN } from "../schemas";
import { planIntentBody } from "./plan-intent";

const anyEnvelope = envelope(z.unknown());

const failed = (requestId: string): Result<never, ApiError> => ({
  ok: false,
  error: { kind: "http", status: 404, requestId, message: null, retryAfter: null, body: null },
});

/** `POST /auth/register`: the account stays pending until the person opens the link of the email. */
export async function register(
  input: {
    firstName: string;
    lastName: string;
    email: string;
    password: string;
    language: string;
    /** The consents accepted, each with the version the backend named (`required_consents`). */
    consents?: readonly { type: string; version: string }[];
    /** The box of the news, only where it was shown: yes or no are both the answer of the person. */
    newsEmails?: boolean;
    /** The plan chosen on the price page: the backend keeps it for the person (an invalid one is ignored there). */
    planIntent?: PlanIntent | null;
  },
  clientIp: string | undefined,
): Promise<Result<unknown, ApiError>> {
  return tenshi().request({
    method: "POST",
    path: "/auth/register",
    body: {
      first_name: input.firstName,
      last_name: input.lastName,
      email: input.email,
      password: input.password,
      language: input.language,
      ...(input.consents !== undefined && input.consents.length > 0
        ? { consents: input.consents.map(({ type, version }) => ({ type, version })) }
        : {}),
      ...(input.newsEmails === undefined ? {} : { news_emails: input.newsEmails }),
      ...(input.planIntent === undefined || input.planIntent === null
        ? {}
        : { plan_intent: planIntentBody(input.planIntent) }),
    },
    clientIp,
    schema: anyEnvelope,
  });
}

/** `GET /confirmation_register/{token}`: works once. A token that is not shaped like one is refused here. */
export async function confirmAccount(
  token: string,
  clientIp: string | undefined,
): Promise<Result<unknown, ApiError>> {
  if (!TOKEN_PATTERN.test(token)) return failed("none");
  const result = await tenshi().request({
    path: `/confirmation_register/${encodeURIComponent(token)}`,
    clientIp,
    schema: anyEnvelope,
  });
  // The backend answers this link with an HTML "account activated" page (200), not JSON: that is a success
  if (!result.ok && result.error.kind === "invalid_response" && result.error.status === 200)
    return { ok: true, value: null };
  return result;
}

/** `POST /forgot_password`: the backend always answers the same, whether the email exists or not. */
export async function forgotPassword(
  email: string,
  clientIp: string | undefined,
): Promise<Result<unknown, ApiError>> {
  return tenshi().request({
    method: "POST",
    path: "/forgot_password",
    body: { email },
    clientIp,
    schema: anyEnvelope,
  });
}

/** `GET /verify_forgot_password/{token}`: is the link of the email still good? */
export async function verifyResetToken(
  token: string,
  clientIp: string | undefined,
): Promise<Result<unknown, ApiError>> {
  if (!TOKEN_PATTERN.test(token)) return failed("none");
  return tenshi().request({
    path: `/verify_forgot_password/${encodeURIComponent(token)}`,
    clientIp,
    // The backend answers a good link with a 302 to its reset page (the web has its own): that is a success
    redirect: "manual",
  });
}

/** `POST /reset_password/{token}`: sets the new password and the backend ends every session of the user. */
export async function resetPassword(
  token: string,
  password: string,
  clientIp: string | undefined,
): Promise<Result<unknown, ApiError>> {
  if (!TOKEN_PATTERN.test(token)) return failed("none");
  return tenshi().request({
    method: "POST",
    path: `/reset_password/${encodeURIComponent(token)}`,
    body: { password },
    clientIp,
    schema: anyEnvelope,
  });
}

/** `POST /auth/resend_confirmation`: always the same generic 200, so it says nothing about the account. */
export async function resendConfirmation(
  email: string,
  clientIp: string | undefined,
): Promise<Result<unknown, ApiError>> {
  return tenshi().request({
    method: "POST",
    path: "/auth/resend_confirmation",
    body: { email },
    clientIp,
    schema: anyEnvelope,
  });
}

/**
 * `GET /me/email/confirm/{token}` (backend 2.1e): public; opens the link sent to the NEW address and finishes the
 * change of email. Works once and closes ALL the sessions of the account. A bad link is 401 `link_invalid`.
 */
export async function confirmEmailChange(
  token: string,
  clientIp: string | undefined,
): Promise<Result<unknown, ApiError>> {
  if (!TOKEN_PATTERN.test(token)) return failed("none");
  return tenshi().request({
    path: `/me/email/confirm/${encodeURIComponent(token)}`,
    clientIp,
    schema: anyEnvelope,
  });
}

const subscriptionEnvelope = envelope(z.object({ email_status: z.string() }));

/** `GET /email/unsubscribe/{token}` (backend 2.1e): only reads the delivery state behind the signed link. */
export async function subscriptionState(
  token: string,
  clientIp: string | undefined,
): Promise<Result<string, ApiError>> {
  if (!TOKEN_PATTERN.test(token)) return failed("none");
  const result = await tenshi().request({
    path: `/email/unsubscribe/${encodeURIComponent(token)}`,
    clientIp,
    schema: subscriptionEnvelope,
  });
  return result.ok ? { ok: true, value: result.value.data.email_status } : result;
}

/** `POST /email/unsubscribe/{token}` or `POST /email/resubscribe/{token}`: answers `data: { email_status, subscribed }`. */
export async function setSubscription(
  token: string,
  subscribe: boolean,
  clientIp: string | undefined,
): Promise<Result<boolean, ApiError>> {
  if (!TOKEN_PATTERN.test(token)) return failed("none");
  const result = await tenshi().request({
    method: "POST",
    path: `/email/${subscribe ? "resubscribe" : "unsubscribe"}/${encodeURIComponent(token)}`,
    clientIp,
    schema: envelope(z.object({ subscribed: z.boolean() })),
  });
  return result.ok ? { ok: true, value: result.value.data.subscribed } : result;
}
