import "server-only";
import { NextResponse } from "next/server";
import { getConfig } from "@/lib/config/server";
import { OAUTH_PROVIDERS } from "@/lib/config/schema";
import { consumeOAuthPending, writeChallengeCookie, writeOAuthPending } from "@/lib/session/write";
import { oauthExchange, oauthStart } from "./dal/oauth";
import { redirect } from "next/navigation";
import { startSession, visitorIp } from "./actions/session";

const back = (origin: string, reason: string) =>
  NextResponse.redirect(new URL(`/sign-in?oauth=${reason}`, origin), 303);

/**
 * `GET /oauth/{provider}/start` (a plain link: the CSP `form-action` would block a form that ends on another site):
 * only a provider the operator turned on. It changes nothing but a mark cookie. The browser goes to the page of
 * the provider; the callback only works in the browser that started here, so a link made by someone else cannot
 * sign you in to their account.
 */
export async function handleOAuthStart(provider: string): Promise<Response> {
  const config = getConfig();
  const known = OAUTH_PROVIDERS.find((name) => name === provider);
  if (known === undefined || !config.oauthProviders.includes(known))
    return new Response(null, { status: 404 });
  const result = await oauthStart(known, await visitorIp());
  if (!result.ok) return back(config.origin, "unavailable");
  await writeOAuthPending();
  return NextResponse.redirect(result.value, 303);
}

/** `GET /oauth/callback?code=`: the backend sends the browser here with a one-time code (or `?error=`). */
export async function handleOAuthCallback(request: Request): Promise<Response> {
  const config = getConfig();
  const url = new URL(request.url);
  const started = await consumeOAuthPending();
  const code = url.searchParams.get("code");
  if (!started || url.searchParams.get("error") !== null || code === null || code.length > 512)
    return back(config.origin, "failed");
  const result = await oauthExchange(code, await visitorIp());
  if (!result.ok) return back(config.origin, "failed");
  if (result.value.step === "two_factor") {
    await writeChallengeCookie({ challenge: result.value.challenge, returnTo: null });
    return redirect("/two-factor");
  }
  return startSession(result.value.tokens, null);
}
