import "server-only";
import { randomBytes } from "node:crypto";
import { NextResponse } from "next/server";
import { getConfig } from "@/lib/config/server";
import { isOAuthProviderName, oauthErrorCode, oauthReturnPath } from "@/lib/config/oauth";
import { reasonOfError } from "@/lib/api-error";
import { readSession } from "@/lib/session/server";
import type { PlanIntent } from "@/lib/session/plan-intent";
import {
  consumeOAuthPending,
  writeChallengeCookie,
  writeOAuthPending,
  writePlanIntent,
} from "@/lib/session/write";
import { currentSite } from "@/features/site/server";
import { loadOAuthProviders } from "./dal/features";
import { oauthConfirmLink, oauthExchange, oauthStart } from "./dal/oauth";
import { redirect } from "next/navigation";
import { startSession, visitorIp } from "./actions/session";

/** Where the person goes back to with a notice: `?oauth=<code of the closed list>` (anything else is `failed`). */
function backTo(origin: string, path: string, code: string | null | undefined): NextResponse {
  const known = oauthErrorCode(code);
  return NextResponse.redirect(
    new URL(`${path}?oauth=${known === "generic" ? "failed" : known}`, origin),
    303,
  );
}

/**
 * `GET /oauth/{provider}/start` (a plain link: the CSP `form-action` would block a form that ends on another site):
 * only a provider the backend offers (and the operator did not narrow away). It makes the random `client_state` that
 * ties the login to this browser and keeps it, with the page the person came from (`?return=`, a closed list), in a
 * cookie. The callback only works in the browser that started here, so a link made by someone else cannot sign you in
 * to their account.
 */
export async function handleOAuthStart(
  provider: string,
  returnRaw?: string | null,
  plan: PlanIntent | null = null,
): Promise<Response> {
  const config = getConfig();
  // At the domain of a company the list is empty: a provider sends people back only to the main address
  if (!isOAuthProviderName(provider) || !(await loadOAuthProviders()).includes(provider))
    return new Response(null, { status: 404 });
  const returnTo = oauthReturnPath(returnRaw);
  const clientState = randomBytes(32).toString("base64url");
  const result = await oauthStart(provider, clientState, await visitorIp());
  if (!result.ok)
    return backTo(
      config.origin,
      returnTo ?? "/sign-in",
      result.error.kind === "http" ? reasonOfError(result.error) : null,
    );
  await writeOAuthPending({ kind: "login", clientState, returnTo });
  // The plan chosen on the price page waits in its cookie, as after the form of the sign-up
  if (plan !== null) await writePlanIntent(plan);
  return NextResponse.redirect(result.value, 303);
}

/**
 * `GET /oauth/callback`: the backend sends the browser here after the provider. Three cases:
 * - `?code=&mode=link&provider=`: a link. Needs the session that started it; `POST /auth/oauth/link/confirm` makes the
 *   link and the person goes back to the connected accounts. The code is never offered to the login exchange.
 * - `?error=<code>`: the provider or the backend refused; the person goes back with the text of that code.
 * - `?code=`: a login, only in the browser that started it (the cookie has the `client_state` to send again).
 */
export async function handleOAuthCallback(request: Request): Promise<Response> {
  // Only the main address is registered with the providers, so nothing comes back to any other one
  if ((await currentSite()).kind !== "main") return new Response(null, { status: 404 });
  const config = getConfig();
  const url = new URL(request.url);
  const pending = await consumeOAuthPending();
  const code = url.searchParams.get("code");
  const error = url.searchParams.get("error");
  const validCode = code !== null && code !== "" && code.length <= 512;

  if (url.searchParams.get("mode") === "link") {
    const session = await readSession();
    if (session === null) return NextResponse.redirect(new URL("/sign-in", config.origin), 303);
    if (!validCode) return backTo(config.origin, "/account/connected", "invalid_code");
    const linked = await oauthConfirmLink(session.at, code);
    if (!linked.ok)
      return backTo(
        config.origin,
        "/account/connected",
        linked.error.kind === "http" ? reasonOfError(linked.error) : null,
      );
    const done = isOAuthProviderName(linked.value) ? linked.value : "";
    return NextResponse.redirect(
      new URL(`/account/connected?connected=${encodeURIComponent(done)}`, config.origin),
      303,
    );
  }

  const landing = pending?.kind === "link" ? "/account/connected" : "/sign-in";
  const loginLanding = pending?.kind === "login" ? (pending.returnTo ?? landing) : landing;
  if (error !== null) return backTo(config.origin, loginLanding, error);
  if (pending?.kind !== "login" || !validCode) return backTo(config.origin, loginLanding, null);

  const result = await oauthExchange(code, pending.clientState, await visitorIp());
  if (!result.ok)
    return backTo(
      config.origin,
      loginLanding,
      result.error.kind === "http" ? reasonOfError(result.error) : null,
    );
  if (result.value.step === "two_factor") {
    await writeChallengeCookie({ challenge: result.value.challenge, returnTo: null });
    return redirect("/two-factor");
  }
  // The invitation page waits for the person after the provider: the account is proven, so the invitation is listed
  return startSession(result.value.tokens, pending.returnTo === "/welcome" ? "/welcome" : null, [
    "/welcome",
  ]);
}
