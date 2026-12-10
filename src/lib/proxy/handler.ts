import { NextResponse, type NextRequest } from "next/server";
import type { WebConfig } from "../config/schema";
import { chooseLocale } from "../i18n/locale";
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
import {
  answersAnywhere,
  existsAtCompany,
  originOf,
  sealedHost,
  sealSiteHost,
  SITE_ACCESS_PATH,
  SITE_HEADER,
  type Site,
} from "../site";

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
  /** Whose address the request came to (specs/020-security.md, section 8). Missing: every address is the main one. */
  site?: (headers: Headers) => Promise<Site>;
}

/** Headers that only the proxy may set: a copy that came with the request is never trusted. */
const OWN_HEADERS = [NONCE_HEADER, RETURN_TO_HEADER, SITE_HEADER, "x-middleware-subrequest"];
const LOCALE_MAX_AGE = 365 * 24 * 60 * 60;

/** The pages the proxy shows in place of the one that was asked for (`src/app/site-status`). */
export const NOT_READY_PATH = "/site-status/not-ready";
export const UNAVAILABLE_PATH = "/site-status/unavailable";
export const MISSING_PATH = "/site-status/missing";

const isPageRequest = (request: NextRequest): boolean =>
  (request.method === "GET" || request.method === "HEAD") &&
  !request.nextUrl.pathname.startsWith("/api/");

/** What to show in place of the page asked for, with the status of a request that is not for a page; `null`: go on. */
function insteadOf(site: Site, pathname: string): { path: string; status: number } | null {
  if (site.kind === "unknown") return { path: NOT_READY_PATH, status: 404 };
  if (site.kind === "unavailable") return { path: UNAVAILABLE_PATH, status: 503 };
  if (site.kind === "company" && !existsAtCompany(pathname))
    return { path: MISSING_PATH, status: 404 };
  return null;
}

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
  const pathname = request.nextUrl.pathname;
  const site: Site =
    deps.site === undefined || answersAnywhere(pathname)
      ? { kind: "main", origin: config.origin }
      : await deps.site(request.headers);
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
    // The names under the domain of a company are not ours to decide about
    hstsSubDomains: site.kind === "main",
    extra,
  });

  const requestHeaders = new Headers(request.headers);
  for (const header of OWN_HEADERS) requestHeaders.delete(header);
  requestHeaders.set(NONCE_HEADER, nonce);
  requestHeaders.set("content-security-policy", security["Content-Security-Policy"] ?? "");
  requestHeaders.set(RETURN_TO_HEADER, `${pathname}${request.nextUrl.search}`);
  if (site.kind === "company") {
    requestHeaders.set(
      SITE_HEADER,
      sealSiteHost(site.host, { keys: config.sessionKeys, now: deps.now() }),
    );
    // Next.js compares the `Origin` of a Server Action with this header: it carries the host that was accepted
    requestHeaders.set("x-forwarded-host", new URL(site.origin).host);
  }

  const instead = insteadOf(site, pathname);
  if (instead !== null) {
    const refused = isPageRequest(request)
      ? NextResponse.rewrite(new URL(instead.path, request.url), {
          request: { headers: requestHeaders },
        })
      : new NextResponse(null, { status: instead.status });
    for (const [name, value] of Object.entries(security)) refused.headers.set(name, value);
    // Nobody keeps it: the address may be ready a moment later
    refused.headers.set("Cache-Control", "no-store");
    return refused;
  }

  // A Server Action that ends in a redirect makes Next.js ask for the new address first, from inside and without the
  // browser. This route changes the session, so it only runs when the browser itself gets there: run twice, the second
  // time would find the session closed by the first one
  if (
    pathname === SITE_ACCESS_PATH &&
    sealedHost(request.headers, { keys: config.sessionKeys, now: deps.now() }) !== null
  )
    return new NextResponse(null, { status: 204, headers: { "Cache-Control": "no-store" } });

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
  const response =
    session.notice !== undefined && isPageRequest(request)
      ? // 303: the next request is a plain GET. The address is the one of the same site, never one read from the request
        NextResponse.redirect(
          new URL(`/sign-in?support=${session.notice}`, originOf(site) ?? config.origin),
          303,
        )
      : NextResponse.next({ request: { headers: requestHeaders } });
  for (const [name, value] of Object.entries(security)) response.headers.set(name, value);
  for (const write of session.writes) response.cookies.set(write.name, write.value, write.options);

  const currentLocale = request.cookies.get(LOCALE_COOKIE)?.value;
  const locale = chooseLocale({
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
