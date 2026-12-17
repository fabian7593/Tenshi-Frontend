import { beforeEach, describe, expect, it, vi } from "vitest";
import { fakeJwt, makeContext } from "../../../test/helpers";
import { DRAWN_FOR_HEADER, markOf } from "@/lib/drawn-for";
import { createSessionData, type SessionData } from "@/lib/session/payload";
import type { BackendClaims } from "@/lib/session/claims";

/** The two answers the door gives to a page of another company: what changed, and the way back. */

const here = vi.hoisted((): { session: unknown; context: unknown } => ({
  session: null,
  context: null,
}));
const enterCompany = vi.hoisted(() => vi.fn());
const endSupportVisit = vi.hoisted(() => vi.fn());
const writeSessionCookie = vi.hoisted(() => vi.fn());
const closedHere = vi.hoisted(() => vi.fn());
const guardSameSite = vi.hoisted(() => vi.fn());

vi.mock("@/lib/session/server", () => ({ readSession: () => Promise.resolve(here.session) }));
vi.mock("@/lib/session/write", () => ({ writeSessionCookie, closedHere }));
vi.mock("@/features/site/server", () => ({ guardSameSite }));
vi.mock("@/features/auth/server", () => ({
  enterCompany,
  loadSessionContext: () => Promise.resolve(here.context),
}));
vi.mock("./dal/console", () => ({ endSupportVisit }));

const { handleGoBack, handleWhoIsSignedIn } = await import("./other-tab");

const tokens = (claims: BackendClaims) => ({
  accessToken: fakeJwt({ id: 7, ...claims }),
  refreshToken: "r",
});
const session = (claims: BackendClaims): SessionData => createSessionData(tokens(claims), 5);
const visit = { sup: { m: "read", v: "9", u: 1 } };
const acme = markOf(session({ org: "acme" }));
const ask = (mark: string, method = "GET") =>
  new Request("https://app.example.com/api/drawn-for", {
    method,
    headers: { [DRAWN_FOR_HEADER]: mark },
  });
const globex = {
  ok: true,
  value: makeContext({
    organization: { id: "globex", name: "Globex" } as never,
  }),
};

beforeEach(() => {
  here.session = session({ org: "globex" });
  here.context = globex;
  guardSameSite.mockResolvedValue(null);
  enterCompany.mockResolvedValue({ ok: true, value: true });
  endSupportVisit.mockResolvedValue({ ok: true, value: tokens({}) });
});

describe("who is signed in now", () => {
  it("has nothing to say to a page that is right", async () => {
    here.session = session({ org: "acme" });
    expect((await handleWhoIsSignedIn(ask(acme))).status).toBe(204);
  });

  it("tells the new company by its name, and never keeps the answer", async () => {
    const answer = await handleWhoIsSignedIn(ask(acme));
    expect(await answer.json()).toEqual({ kind: "company", company: "Globex", canGoBack: true });
    expect(answer.headers.get("cache-control")).toContain("no-store");
  });

  it("tells that nobody is signed in, and that it does not know", async () => {
    here.context = { ok: false, error: { kind: "timeout" } };
    expect(await (await handleWhoIsSignedIn(ask(acme))).json()).toEqual({ kind: "unknown" });
  });

  it("says whether the session was closed from this browser, or ended in another way", async () => {
    here.session = null;
    for (const closed of [true, false]) {
      closedHere.mockResolvedValue(closed);
      expect(await (await handleWhoIsSignedIn(ask(acme))).json()).toEqual({
        kind: "signed_out",
        here: closed,
      });
    }
  });
});

describe("the way back", () => {
  it("enters the company of the page again", async () => {
    expect((await handleGoBack(ask(acme, "POST"))).status).toBe(204);
    expect(enterCompany).toHaveBeenCalledWith(here.session, "acme");
    expect(endSupportVisit).not.toHaveBeenCalled();
  });

  it("leaves the support visit first, and stays out of any company when the page had none", async () => {
    here.session = session({ org: "globex", ...visit });
    expect((await handleGoBack(ask("7/", "POST"))).status).toBe(204);
    expect(endSupportVisit).toHaveBeenCalledTimes(1);
    expect(writeSessionCookie).toHaveBeenCalledWith(expect.objectContaining({ created: 5 }));
    expect(enterCompany).not.toHaveBeenCalled();
    expect((await handleGoBack(ask(acme, "POST"))).status).toBe(204);
    expect(enterCompany).toHaveBeenCalledWith(expect.anything(), "acme");
  });

  it("changes nothing for another account, for a support visit, or without a session", async () => {
    for (const mark of ["8/acme", "7/acme/support", "nothing", "-"])
      expect((await handleGoBack(ask(mark, "POST"))).status).toBe(409);
    here.session = null;
    expect((await handleGoBack(ask(acme, "POST"))).status).toBe(409);
    expect(enterCompany).not.toHaveBeenCalled();
  });

  it("says when the backend did not let the person in", async () => {
    enterCompany.mockResolvedValue({ ok: false, error: { kind: "http", status: 403 } });
    expect((await handleGoBack(ask(acme, "POST"))).status).toBe(409);
    here.session = session({ org: "globex", ...visit });
    endSupportVisit.mockResolvedValue({ ok: false, error: { kind: "timeout" } });
    expect((await handleGoBack(ask(acme, "POST"))).status).toBe(409);
  });

  it("only listens to a page of the same site", async () => {
    guardSameSite.mockResolvedValue(new Response(null, { status: 403 }));
    expect((await handleGoBack(ask(acme, "POST"))).status).toBe(403);
    expect(enterCompany).not.toHaveBeenCalled();
  });
});
