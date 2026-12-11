import { describe, expect, it } from "vitest";
import { fakeJwt } from "../../../test/helpers";
import { createSessionData } from "../session/payload";
import type { BackendClaims } from "../session/claims";
import {
  doorFor,
  DRAWN_FOR_PATH,
  fileAddress,
  holderOf,
  isFileRoute,
  readMark,
  SIGNED_OUT,
} from "./mark";
import { markOf } from "./session-mark";

// The claims as the backend writes them (`tenshi/helpers/JWT.ts`): `id`, `org` and `sup`
const session = (claims: BackendClaims) =>
  createSessionData({ accessToken: fakeJwt(claims), refreshToken: "r" }, 0);
const acme = markOf(session({ id: 7, sid: "s1", org: "acme", org_role: "owner" }));
const globex = markOf(session({ id: 7, sid: "s2", org: "globex", org_role: "owner" }));
const visit = markOf(session({ id: 7, org: "acme", sup: { m: "read", v: "9", u: 1 } }));

describe("the mark of a page", () => {
  it("names the account, the company and a support visit", () => {
    expect(acme).toBe("7/acme");
    expect(visit).toBe("7/acme/support");
    expect(markOf(session({ id: 7 }))).toBe("7/");
    expect(markOf(null)).toBe(SIGNED_OUT);
    expect(new Set([acme, globex, visit]).size).toBe(3);
  });

  it("is the same when the same person signs in again to the same company", () => {
    expect(markOf(session({ id: 7, sid: "another", org: "acme" }))).toBe(acme);
  });

  it("reads back whom it names", () => {
    expect(holderOf(acme)).toEqual({ account: "7", company: "acme", support: false });
    expect(holderOf(visit)).toEqual({ account: "7", company: "acme", support: true });
    expect(holderOf("7/")).toEqual({ account: "7", company: null, support: false });
    expect(holderOf(SIGNED_OUT)).toBeNull();
    expect(holderOf(null)).toBeNull();
    const odd = markOf(session({ id: "a/b", org: "ñ 1" }));
    expect(readMark(odd)).toBe(odd);
    expect(holderOf(odd)).toEqual({ account: "a/b", company: "ñ 1", support: false });
  });

  it("drops what is not a mark", () => {
    for (const value of [null, "", "acme", "7/acme/owner", "7/<b>", `7/${"a".repeat(400)}`])
      expect(readMark(value)).toBeNull();
    expect(readMark(acme)).toBe(acme);
    expect(readMark(SIGNED_OUT)).toBe(SIGNED_OUT);
  });
});

describe("the door", () => {
  const ask = (method: string, drawnFor: string | null, now: string, pathname = "/org/members") =>
    doorFor({ method, pathname, drawnFor }, now);

  it("lets the page of the company of the session go on", () => {
    expect(ask("POST", acme, acme)).toBe("open");
    expect(ask("GET", acme, acme)).toBe("open");
  });

  it("stops an action of a page of another company, of another account or of a support visit", () => {
    expect(ask("POST", acme, globex)).toBe("shut");
    expect(ask("POST", acme, "8/acme")).toBe("shut");
    expect(ask("POST", acme, visit)).toBe("shut");
    expect(ask("POST", visit, acme)).toBe("shut");
  });

  it("stops an action that does not say whom its page was drawn for", () => {
    expect(ask("POST", null, acme)).toBe("shut");
    expect(ask("DELETE", null, acme)).toBe("shut");
  });

  it("runs the action of a page without anybody as a visitor, never with the session of another tab", () => {
    expect(ask("POST", SIGNED_OUT, acme)).toBe("signed-out");
  });

  it("lets an action go on when nobody is signed in (it has nothing to touch and sends to sign in)", () => {
    expect(ask("POST", acme, SIGNED_OUT)).toBe("open");
    expect(ask("POST", null, SIGNED_OUT)).toBe("open");
  });

  it("never draws a page of one company inside the frame of another", () => {
    expect(ask("GET", acme, globex)).toBe("shut");
    expect(ask("GET", acme, SIGNED_OUT)).toBe("new-document");
    expect(ask("GET", SIGNED_OUT, acme)).toBe("new-document");
  });

  it("lets the browser ask for a whole document: it draws itself for who is signed in", () => {
    expect(ask("GET", null, globex)).toBe("open");
    expect(ask("HEAD", null, globex)).toBe("open");
  });

  it("gives a file only to a page of the same company", () => {
    const pdf = "/billing/receipts/4/pdf";
    expect(ask("GET", acme, acme, pdf)).toBe("open");
    expect(ask("GET", acme, globex, pdf)).toBe("shut");
    expect(ask("GET", null, globex, pdf)).toBe("shut");
    expect(ask("GET", SIGNED_OUT, globex, pdf)).toBe("shut");
    expect(ask("GET", acme, SIGNED_OUT, pdf)).toBe("open");
  });

  it("always answers who is signed in now", () => {
    expect(ask("GET", acme, globex, DRAWN_FOR_PATH)).toBe("open");
    expect(ask("POST", acme, globex, DRAWN_FOR_PATH)).toBe("open");
  });
});

describe("the address of a file", () => {
  it("carries the mark of its page", () => {
    expect(fileAddress("/billing/receipts/4/pdf", acme)).toBe(
      "/billing/receipts/4/pdf?drawn_for=7%2Facme",
    );
    expect(fileAddress("/platform/metrics/csv?months=6", "7/")).toBe(
      "/platform/metrics/csv?months=6&drawn_for=7%2F",
    );
    expect(isFileRoute("/billing/receipts/4/pdf")).toBe(true);
    expect(isFileRoute("/billing/receipts/4")).toBe(false);
  });
});
