import "server-only";
import { redirect } from "next/navigation";
import { headers } from "next/headers";
import { getConfig } from "@/lib/config/server";
import { clientIpFrom } from "@/lib/security/client-ip";
import { RETURN_TO_PREFIXES, safeReturnTo } from "@/lib/security/return-to";
import { createSessionData, type Tokens } from "@/lib/session/payload";
import { hasModule, landingPath, needsCompany } from "@/lib/session/context";
import { settlePlanIntent } from "../plan-landing";
import { writeLocaleCookie, writeSessionCookie, writeThemeCookie } from "@/lib/session/write";
import { isSupportedLocale } from "@/lib/i18n/locale";
import { loadSessionContext } from "../dal/context";
import type { ApiError } from "../dal/sign-in";
import type { AuthFormState } from "../schemas";

/** IP of the visitor for the rate limits of the backend (see TENSHI_FRONTEND_TRUSTED_PROXY_HOPS). */
export async function visitorIp(): Promise<string | undefined> {
  return clientIpFrom(await headers(), getConfig().trustedProxyHops);
}

/** Form error for a failed call: rate limit and unavailable are told apart; everything else is the form's own. */
export function errorState(error: ApiError, whenRefused: AuthFormState["error"]): AuthFormState {
  if (error.kind === "http" && error.status === 429) return { error: "tooManyRequests" };
  if (error.kind === "http" && [400, 401, 403, 404, 422].includes(error.status)) {
    return { error: whenRefused };
  }
  return { error: "unavailable" };
}

/**
 * Opens the session with the tokens of the backend: writes the sealed cookie, keeps the language and theme of the
 * user, and goes to the page asked for (a safe `returnTo`) or to the area that fits the role.
 */
export async function startSession(
  tokens: Tokens,
  returnTo: string | null,
  /** Pages besides the areas of the application that `returnTo` may name (the invitation page). */
  extraPaths: readonly string[] = [],
): Promise<never> {
  const session = createSessionData(tokens, Date.now());
  const context = await loadSessionContext(session);
  if (context.ok) {
    if (isSupportedLocale(context.value.locale)) {
      session.locale = context.value.locale;
      await writeLocaleCookie(context.value.locale);
    }
    await writeThemeCookie(context.value.theme);
  }
  await writeSessionCookie(session);
  // A person who chose a plan lands on the screen that chooses it, on any device: the plan lives on the server
  // (`plan_intent` of the context); the cookie of this browser only fills in when the server has none yet. A person with
  // no company yet first creates one: that step goes on to it.
  const intent =
    context.ok && hasModule(context.value, "billing")
      ? await settlePlanIntent(session, context.value)
      : null;
  const chose = context.ok && intent !== null && !needsCompany(context.value);
  const landing = context.ok ? (chose ? "/billing/plans" : landingPath(context.value)) : "/app";
  return redirect(safeReturnTo(returnTo, landing, [...RETURN_TO_PREFIXES, ...extraPaths]));
}
