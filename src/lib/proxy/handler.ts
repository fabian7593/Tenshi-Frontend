import { NextResponse, type NextRequest } from "next/server";
import type { WebConfig } from "../config/schema";
import { resolveLocale } from "../i18n/locale";
import { clientIpFrom } from "../security/client-ip";
import { buildSecurityHeaders } from "../security/headers";
import { isCheckoutPath, sourcesFor, type OfferedProvider } from "../security/provider-sources";
import { NONCE_HEADER, RETURN_TO_HEADER } from "../security/nonce";
import {
  clearingCookieOptions,
  cookieName,
  LOCALE_COOKIE,
  replaceCookieHeader,
  SESSION_COOKIE,
  sealedCookieOptions,
} from "../session/cookies";
import {
  cookieLifetimeSeconds,
  endNoticeOf,
  openSession,
  sealSession,
  shouldTouch,
  touch,
  type SessionData,
} from "../session/payload";
import type { Renewer } from "../session/renew";

export interface ProxyDeps {
  config: WebConfig;
  renewer: Renewer;
  now: () => number;
  nonce: () => string;
  /**
   * The payment providers the backend offers right now. Asked only on the routes of the checkout, to open the domains of
   * the provider widgets there and nowhere else. Missing or failing: the strict policy stays.
   */
  providers?: () => Promise<readonly OfferedProvider[]>;
}

/** Headers that only the proxy may set: a copy that came with the request is never trusted. */
const OWN_HEADERS = [NONCE_HEADER, RETURN_TO_HEADER, "x-middleware-subrequest"];
const LOCALE_MAX_AGE = 365 * 24 * 60 * 60;

type CookieWrite = { name: string; value: string; options: object };

interface SessionStep {
  writes: CookieWrite[];
  /** `undefined`: the request cookie stays; `null`: remove it; string: replace it. */
  requestCookie: string | null | undefined;
  data: SessionData | null;
  /**
   * The session ended because of its company (suspended or closed by the platform, or a client space its agency paused):
   * the sign-in page says why (`?support=`).
   */
  notice?: "suspended" | "closed" | "paused";
}

async function stepSession(request: NextRequest, deps: ProxyDeps): Promise<SessionStep> {
  const { config } = deps;
  const name = cookieName(SESSION_COOKIE, config.secureOrigin);
  const sealed = request.cookies.get(name)?.value;
  if (sealed === undefined) return { writes: [], requestCookie: undefined, data: null };

  const now = deps.now();
  const clear: SessionStep = {
    writes: [{ name, value: "", options: clearingCookieOptions(config.secureOrigin) }],
    requestCookie: null,
    data: null,
  };
  const opened = openSession(sealed, config.sessionKeys, now);
  if (!opened.ok) return clear;

  const outcome = await deps.renewer.ensureFresh(opened.value.data, {
    clientIp: clientIpFrom(request.headers, config.trustedProxyHops),
  });
  if (outcome.kind === "ended") {
    const notice = endNoticeOf(outcome.reason);
    return notice === null ? clear : { ...clear, notice };
  }
  if (outcome.kind === "unavailable")
    return { writes: [], requestCookie: undefined, data: outcome.data };

  const changed =
    outcome.kind === "renewed" || opened.value.rotated || shouldTouch(outcome.data, now);
  if (!changed) return { writes: [], requestCookie: undefined, data: outcome.data };
  const data = touch(outcome.data, now);
  const value = sealSession(data, config.sessionKeys, now);
  return {
    writes: [
      {
        name,
        value,
        options: sealedCookieOptions(config.secureOrigin, cookieLifetimeSeconds(data, now)),
      },
    ],
    requestCookie: value,
    data,
  };
}

/** Nonce and security headers, session renewal and the locale cookie of one request. */
export async function handleProxy(request: NextRequest, deps: ProxyDeps): Promise<NextResponse> {
  const { config } = deps;
  const nonce = deps.nonce();
  let extra = null;
  if (deps.providers !== undefined && isCheckoutPath(request.nextUrl.pathname)) {
    try {
      extra = sourcesFor(await deps.providers(), new URL(config.apiUrl).origin);
    } catch {
      extra = null;
    }
  }
  const security = buildSecurityHeaders({
    nonce,
    production: config.production,
    secureOrigin: config.secureOrigin,
    extra,
  });

  const requestHeaders = new Headers(request.headers);
  for (const header of OWN_HEADERS) requestHeaders.delete(header);
  requestHeaders.set(NONCE_HEADER, nonce);
  requestHeaders.set("content-security-policy", security["Content-Security-Policy"] ?? "");
  requestHeaders.set(RETURN_TO_HEADER, `${request.nextUrl.pathname}${request.nextUrl.search}`);

  const session = await stepSession(request, deps);
  if (session.requestCookie !== undefined) {
    const name = cookieName(SESSION_COOKIE, config.secureOrigin);
    requestHeaders.set(
      "cookie",
      replaceCookieHeader(request.headers.get("cookie"), name, session.requestCookie),
    );
  }

  // A page the person asked for with a session that the platform just ended: they land on the sign-in with the reason
  // (a call of a Server Action or of a script is not a page: it only loses the session)
  const asksForPage =
    (request.method === "GET" || request.method === "HEAD") &&
    !request.nextUrl.pathname.startsWith("/api/");
  const response =
    session.notice !== undefined && asksForPage
      ? // 303: the next request is a plain GET. The address is built on the configured origin (no host is guessed)
        NextResponse.redirect(new URL(`/sign-in?support=${session.notice}`, config.origin), 303)
      : NextResponse.next({ request: { headers: requestHeaders } });
  for (const [name, value] of Object.entries(security)) response.headers.set(name, value);
  for (const write of session.writes) response.cookies.set(write.name, write.value, write.options);

  const currentLocale = request.cookies.get(LOCALE_COOKIE)?.value;
  const locale = resolveLocale({
    preference: session.data?.locale,
    cookie: currentLocale,
    acceptLanguage: request.headers.get("accept-language"),
  });
  if (currentLocale !== locale) {
    response.cookies.set(LOCALE_COOKIE, locale, {
      httpOnly: false,
      sameSite: "lax",
      secure: config.secureOrigin,
      path: "/",
      maxAge: LOCALE_MAX_AGE,
    });
  }
  return response;
}
