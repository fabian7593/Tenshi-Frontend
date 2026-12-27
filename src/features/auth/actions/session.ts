import "server-only";
import { redirect } from "next/navigation";
import { currentCompanySite } from "@/features/site/server";
import { RETURN_TO_PREFIXES, safeReturnTo } from "@/lib/security/return-to";
import { createSessionData, type SessionData, type Tokens } from "@/lib/session/payload";
import { hasModule, type SessionContext } from "@/lib/session/context";
import { landingPath, needsCompany } from "@/lib/session/place";
import { landingAt, type CompanySite } from "@/lib/site";
import { settlePlanIntent } from "../plan-landing";
import {
  keepThemeOfAccount,
  readInvitationToken,
  writeLocaleCookie,
  writeSessionCookie,
} from "@/lib/session/write";
import { resolveLocale } from "@/lib/i18n/locale";
import { loadSessionContext } from "../dal/site-access";
import { logout } from "../dal/sign-out";
import type { ApiError } from "../dal/sign-in";
import type { AuthFormState } from "../schemas";
import { landAtSite, pathOfLanding } from "../site-landing";
import { visitorIp } from "../visitor-ip";

export { visitorIp };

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
  const site = await currentCompanySite();
  if (site !== null) return startSessionAt(site, session, returnTo, extraPaths);
  const context = await loadSessionContext(session);
  if (context.ok) await keepPreferences(session, context.value);
  await writeSessionCookie(session);
  // A person who chose a plan lands on the screen that chooses it, on any device: the plan lives on the server
  // (`plan_intent` of the context); the cookie of this browser only fills in when the server has none yet. A person with
  // no company yet first creates one: that step goes on to it.
  const intent =
    context.ok && hasModule(context.value, "billing")
      ? await settlePlanIntent(session, context.value)
      : null;
  const chose = context.ok && intent !== null && !needsCompany(context.value);
  // Who came from the link of an invitation goes on to it, also when they already work in another company
  const landing =
    (await readInvitationToken()) !== null
      ? "/welcome"
      : context.ok
        ? chose
          ? "/billing/plans"
          : landingPath(context.value)
        : "/app";
  return redirect(safeReturnTo(returnTo, landing, [...RETURN_TO_PREFIXES, ...extraPaths]));
}

/** The language and theme of the user, in the session and in the cookies the pages read. */
async function keepPreferences(session: SessionData, context: SessionContext): Promise<void> {
  const locale = resolveLocale(context.locale);
  if (locale !== null) {
    session.locale = locale;
    await writeLocaleCookie(locale);
  }
  // Without the module the backend knows no theme: the one of this browser stays
  if (hasModule(context, "preferences")) await keepThemeOfAccount(context.theme);
}

/**
 * The same at the own domain of a company: the person lands in that company or in their client space of its agency. Who
 * has nothing there gets no cookie: the session is closed in the backend and the sign-in page says why.
 */
async function startSessionAt(
  site: CompanySite,
  opened: SessionData,
  returnTo: string | null,
  extraPaths: readonly string[],
): Promise<never> {
  const landing = await landAtSite(opened, site);
  if (landing.kind === "invited") {
    await writeSessionCookie(opened);
    return redirect(pathOfLanding(landing));
  }
  if (landing.kind !== "in") {
    await logout(opened, await visitorIp());
    return redirect(pathOfLanding(landing));
  }
  const { session } = landing;
  const context = await loadSessionContext(session);
  if (context.ok) await keepPreferences(session, context.value);
  await writeSessionCookie(session);
  const invited = (await readInvitationToken()) !== null;
  const home = invited ? "/welcome" : landingAt(context.ok ? landingPath(context.value) : "/app");
  return redirect(landingAt(safeReturnTo(returnTo, home, [...RETURN_TO_PREFIXES, ...extraPaths])));
}
