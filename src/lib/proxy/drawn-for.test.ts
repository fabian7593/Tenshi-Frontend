import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { unstable_doesMiddlewareMatch } from "next/experimental/testing/server";
import { NextRequest } from "next/server";
import { describe, expect, it, vi } from "vitest";
import { fakeJwt, productionEnv } from "../../../test/helpers";
import { config as proxyConfig } from "../../proxy";
import { parseEnvironment } from "../config/schema";
import {
  CHANGED,
  DRAWN_FOR_HEADER,
  DRAWN_FOR_PATH,
  isFileRoute,
  PAYS_HEADER,
  SIGNED_OUT,
} from "../drawn-for";
import { createSessionData, sealSession } from "../session/payload";
import { createRenewer, type RefreshFunction } from "../session/renew";
import { CHANGED_PATH, handleProxy } from "./handler";

const clock = 1_700_000_000_000;
const parsed = parseEnvironment(productionEnv());
if (!parsed.ok) throw new Error("test environment is not valid");
const { config } = parsed;
const COOKIE = "__Host-tenshi_session";
const ACME = "7/acme";
const GLOBEX = "7/globex";

const tokens = (org: string, secondsLeft = 900) => ({
  accessToken: fakeJwt({ id: 7, org, exp: Math.floor(clock / 1000) + secondsLeft }),
  refreshToken: "r",
});
/** The one cookie of the browser: every tab works in this company. */
const cookieOf = (org: string, secondsLeft?: number) =>
  `${COOKIE}=${sealSession(createSessionData(tokens(org, secondsLeft), clock), config.sessionKeys, clock)}`;

interface Ask {
  method?: string;
  path?: string;
  cookie?: string;
  drawnFor?: string;
  headers?: Record<string, string>;
  refresh?: RefreshFunction;
}

function ask({ method = "GET", path: to = "/org/members", ...rest }: Ask): Promise<Response> {
  const headers = new Headers(rest.headers);
  if (rest.cookie !== undefined) headers.set("cookie", rest.cookie);
  if (rest.drawnFor !== undefined) headers.set(DRAWN_FOR_HEADER, rest.drawnFor);
  return handleProxy(new NextRequest(`https://app.example.com${to}`, { method, headers }), {
    config,
    renewer: createRenewer({ refresh: rest.refresh ?? vi.fn(), now: () => clock }),
    now: () => clock,
    nonce: () => "N",
  });
}

const action = (rest: Ask) =>
  ask({ method: "POST", headers: { "next-action": "any-action-of-today-or-tomorrow" }, ...rest });
/** The answer lets the request reach the app (a page, an action or a route). */
const runs = (response: Response) => response.headers.get("x-middleware-next") === "1";
const sentMark = (response: Response) =>
  response.headers.get(`x-middleware-request-${DRAWN_FOR_HEADER}`);
const sentCookie = (response: Response) => response.headers.get("x-middleware-request-cookie");

describe("a page of one company and the session of another", () => {
  it("runs no action, whichever it is, and says why", async () => {
    const refused = await action({ cookie: cookieOf("globex"), drawnFor: ACME });
    expect(runs(refused)).toBe(false);
    expect(refused.status).toBe(409);
    expect(refused.headers.get(DRAWN_FOR_HEADER)).toBe(CHANGED);
    expect(refused.headers.get("cache-control")).toBe("no-store");
    expect(refused.headers.get("x-frame-options")).toBe("DENY");
    expect(runs(await action({ cookie: cookieOf("acme"), drawnFor: ACME }))).toBe(true);
  });

  it("runs no action that does not say whom its page was drawn for", async () => {
    for (const drawnFor of [undefined, "acme", "<b>"]) {
      const refused = await action({ cookie: cookieOf("acme"), drawnFor });
      expect(runs(refused)).toBe(false);
      // A form sent before the page was ready: the browser draws the page again
      expect(refused.status).toBe(303);
      expect(refused.headers.get("location")).toBe("https://app.example.com/org/members");
    }
  });

  it("keeps the tokens that were renewed on the way to a refusal", async () => {
    const refresh = vi
      .fn<RefreshFunction>()
      .mockResolvedValue({ kind: "ok", ...tokens("globex"), refreshToken: "r2" });
    const refused = await action({ cookie: cookieOf("globex", 30), drawnFor: ACME, refresh });
    expect(refused.status).toBe(409);
    expect(refused.headers.getSetCookie().some((line) => line.startsWith(`${COOKIE}=`))).toBe(true);
  });

  it("draws no page of one company inside the frame of the other", async () => {
    const refused = await ask({ cookie: cookieOf("globex"), drawnFor: ACME });
    expect(refused.status).toBe(409);
    expect(refused.headers.get(DRAWN_FOR_HEADER)).toBe(CHANGED);
  });

  it("gives no file of one company to a page of the other", async () => {
    const pdf = "/billing/receipts/4/pdf";
    const from = (mark: string) => `${pdf}?drawn_for=${encodeURIComponent(mark)}`;
    expect(runs(await ask({ cookie: cookieOf("acme"), path: from(ACME) }))).toBe(true);
    for (const to of [from(ACME), pdf, `${pdf}?drawn_for=x`]) {
      const refused = await ask({ cookie: cookieOf("globex"), path: to });
      expect(new URL(refused.headers.get("x-middleware-rewrite") ?? "").pathname).toBe(
        CHANGED_PATH,
      );
    }
  });

  it("still answers who is signed in now", async () => {
    const cookie = cookieOf("globex");
    expect(runs(await ask({ cookie, drawnFor: ACME, path: DRAWN_FOR_PATH }))).toBe(true);
    const back = await ask({ cookie, drawnFor: ACME, path: DRAWN_FOR_PATH, method: "POST" });
    expect(runs(back)).toBe(true);
    // The route needs the mark of the page that asks, not the one of the session
    expect(sentMark(back)).toBe(ACME);
  });
});

describe("the checkout, the one page with a policy of its own", () => {
  const CHECKOUT = "/billing/checkout?kind=renew";
  const soft = (path: string, headers: Record<string, string> = {}) =>
    ask({ cookie: cookieOf("acme"), drawnFor: ACME, path, headers });

  it("is drawn in a new document, however the person arrives from inside the app", async () => {
    // A policy belongs to the document: the one of the page of before does not let the provider draw its form
    const refused = await soft(CHECKOUT);
    expect(refused.status).toBe(409);
    expect(refused.headers.get(DRAWN_FOR_HEADER)).toBeNull();
    expect(runs(await ask({ cookie: cookieOf("acme"), path: CHECKOUT }))).toBe(true);
    expect(runs(await soft("/billing"))).toBe(true);
  });

  it("goes on inside its own document, which says that it has the policy", async () => {
    const page = await ask({ cookie: cookieOf("acme"), path: CHECKOUT });
    expect(page.headers.get(`x-middleware-request-${PAYS_HEADER}`)).toBe("1");
    expect(runs(await soft(CHECKOUT, { [PAYS_HEADER]: "1" }))).toBe(true);
    expect(runs(await soft("/billing/return?payment=PAY-1", { [PAYS_HEADER]: "1" }))).toBe(true);
    const other = await ask({ cookie: cookieOf("acme"), path: "/billing" });
    expect(other.headers.get(`x-middleware-request-${PAYS_HEADER}`)).toBeNull();
  });

  it("is still shut for the page of another company", async () => {
    const refused = await ask({ cookie: cookieOf("globex"), drawnFor: ACME, path: CHECKOUT });
    expect(refused.headers.get(DRAWN_FOR_HEADER)).toBe(CHANGED);
  });

  it("pays from its own page without asking for another one", async () => {
    expect(runs(await action({ cookie: cookieOf("acme"), drawnFor: ACME, path: CHECKOUT }))).toBe(
      true,
    );
  });
});

describe("a whole page, and a page with nobody signed in", () => {
  it("tells the page whom it is drawn for", async () => {
    expect(sentMark(await ask({ cookie: cookieOf("globex") }))).toBe(GLOBEX);
    expect(sentMark(await ask({}))).toBe(SIGNED_OUT);
  });

  it("runs the sign-in left open in another tab without the session of this one", async () => {
    const response = await action({
      cookie: `a=1; ${cookieOf("globex")}`,
      drawnFor: SIGNED_OUT,
      path: "/sign-in",
    });
    expect(runs(response)).toBe(true);
    expect(sentCookie(response)).toBe("a=1");
  });

  it("asks for a whole page after signing in or out, without any notice", async () => {
    for (const request of [
      { cookie: cookieOf("acme"), drawnFor: SIGNED_OUT },
      { drawnFor: ACME },
    ]) {
      const response = await ask(request);
      expect(response.status).toBe(409);
      expect(response.headers.get(DRAWN_FOR_HEADER)).toBeNull();
    }
  });

  it("lets the action of an ended session go on: it sends the person to sign in", async () => {
    expect(runs(await action({ drawnFor: ACME }))).toBe(true);
  });
});

/** Every file called `name` under `src/app`, as the address it answers (groups out, parameters filled). */
function addressesOf(name: RegExp): { address: string; file: string }[] {
  const app = path.join(process.cwd(), "src/app");
  return readdirSync(app, { recursive: true, encoding: "utf8" })
    .filter((file) => name.test(path.basename(file)))
    .map((file) => ({
      file: path.join(app, file),
      address: `/${path
        .dirname(file)
        .split(path.sep)
        .filter((part) => part !== "." && !part.startsWith("("))
        .map((part) => part.replace(/^\[+(\.\.\.)?(.+?)\]+$/, "$2"))
        .join("/")}`,
    }));
}

describe("what works without a page of this web", () => {
  const signedIn = () => ({ cookie: cookieOf("acme") });
  /** What a browser says when nobody in this web asked for the address: typed, a bookmark, or a link of an email. */
  const typed = { "sec-fetch-site": "none", "sec-fetch-mode": "navigate" };
  const linked = { "sec-fetch-site": "cross-site", "sec-fetch-mode": "navigate" };

  it("opens the links that arrive from outside, with a session and without one", async () => {
    for (const to of [
      "/accept-invitation/token-1",
      "/reset-password/token-1",
      "/confirm/token-1",
      "/confirm-email/token-1",
      "/unsubscribe/token-1",
      "/oauth/callback?code=1&state=2",
      "/oauth/google/start",
      "/billing/return?payment=PAY-1",
      "/billing/checkout?kind=renew",
      "/sign-in?returnTo=%2Fbilling",
      "/pricing",
      "/o/acme/sign-in",
      "/api/health",
      "/api/tls/allowed?domain=app.example.com",
    ])
      for (const headers of [typed, linked, {}])
        for (const who of [signedIn(), {}])
          expect([to, runs(await ask({ ...who, path: to, headers }))]).toEqual([to, true]);
  });

  it("lets a machine in: it has no session, so it can touch nothing of anybody", async () => {
    for (const method of ["GET", "HEAD", "POST"])
      expect(runs(await ask({ method, path: "/api/health" }))).toBe(true);
    // A provider or a mail program that calls back with a form: the browser sends no cookie with it either
    expect(runs(await ask({ method: "POST", path: "/billing/return", headers: linked }))).toBe(
      true,
    );
    expect(runs(await ask({ method: "POST", path: "/unsubscribe/token-1" }))).toBe(true);
  });

  it("gives a file opened in a new tab, from a bookmark or from an email", async () => {
    const file = "/billing/receipts/3/pdf";
    const own = `${file}?drawn_for=${encodeURIComponent(ACME)}`;
    for (const headers of [{ "sec-fetch-site": "none" }, { "sec-fetch-site": "same-origin" }])
      expect(runs(await ask({ ...signedIn(), path: own, headers }))).toBe(true);
    for (const headers of [typed, linked])
      expect(runs(await ask({ ...signedIn(), path: file, headers }))).toBe(true);
    // A link of a page of ours that forgot the mark, and one of another company, stay shut
    for (const [to, headers] of [
      [file, { "sec-fetch-site": "same-origin" }],
      [file, {}],
      [`${file}?drawn_for=${encodeURIComponent(GLOBEX)}`, typed],
    ] as const)
      expect(runs(await ask({ ...signedIn(), path: to, headers }))).toBe(false);
  });
});

describe("nothing goes around the door", () => {
  it("every page and every route of the app goes through the proxy, where the door is", () => {
    const addresses = addressesOf(/^(page|route)\.tsx?$/).map((item) => item.address);
    expect(addresses.length).toBeGreaterThan(60);
    const outside = addresses.filter(
      (url) => !unstable_doesMiddlewareMatch({ config: proxyConfig, nextConfig: {}, url }),
    );
    expect(outside).toEqual([]);
  });

  it("every route that answers a file of somebody asks for the mark of its page", () => {
    /** What is nobody's: marks of the app, health checks, and the steps of signing in, which draw a page after them. */
    const ofNobody = [
      "/accept-invitation/token",
      "/api/drawn-for",
      "/api/health",
      "/api/tls/allowed",
      "/apple-icon",
      "/brand/icon",
      "/brand/logo/file",
      // The script of the chat for the customers, loaded by the websites of the companies (spec 130, 5.10)
      "/c/widget.js",
      "/oauth/callback",
      "/oauth/provider/start",
      "/site-access",
      "/site-status/unavailable",
    ];
    const unmarked = addressesOf(/^route\.tsx?$/)
      .filter(({ file }) => /export (async )?function GET/.test(readFileSync(file, "utf8")))
      .map((item) => item.address)
      .filter((address) => !isFileRoute(address));
    expect(unmarked.sort()).toEqual(ofNobody);
  });
});
