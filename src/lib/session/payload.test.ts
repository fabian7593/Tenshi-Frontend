import { describe, expect, it } from "vitest";
import { fakeJwt, key } from "../../../test/helpers";
import {
  SESSION_LIMITS,
  capReached,
  cookieLifetimeSeconds,
  createSessionData,
  endNoticeOf,
  isCompanyEndReason,
  needsRenewal,
  openSession,
  readClaims,
  sealSession,
  shouldTouch,
  touch,
  withTokens,
} from "./payload";
import { CLAIM } from "./claims";
import { seal } from "./seal";

const now = 1_700_000_000_000;
const tokens = (exp = Math.floor(now / 1000) + 900) => ({
  accessToken: fakeJwt({ exp, sid: "s-1", id: 7, org: "acme" }),
  refreshToken: "refresh-1",
});

describe("readClaims", () => {
  it("reads the names the backend writes, all in one place", () => {
    // Copied from `claimsOf` of the backend (`tenshi/helpers/JWT.ts`): if it changes there, it changes here first
    expect(Object.values(CLAIM)).toEqual([
      "id",
      "email",
      "role",
      "user_name",
      "sid",
      "org",
      "org_role",
      "sup",
      "iat",
      "exp",
    ]);
    const written = { id: "u-1", email: "a@example.com", role: "user", sid: "s", org: "acme" };
    const token = fakeJwt({
      ...written,
      org_role: "owner",
      sup: { m: "read", v: "9", u: 1 },
      exp: 5,
    });
    expect(readClaims(token)).toEqual({
      exp: 5,
      sid: "s",
      account: "u-1",
      org: "acme",
      support: true,
    });
  });

  it("reads exp, sid, the account, the company and the support visit, with the names of the backend", () => {
    expect(readClaims(fakeJwt({ exp: 10, sid: "a", id: 3, org: "o1", org_role: "owner" }))).toEqual(
      {
        exp: 10,
        sid: "a",
        account: "3",
        org: "o1",
        support: false,
      },
    );
    expect(
      readClaims(fakeJwt({ id: "u-1", sid: 4, org: "o2", sup: { m: "read", v: "9", u: 1 } })),
    ).toEqual({ exp: null, sid: "4", account: "u-1", org: "o2", support: true });
  });

  it("is empty for anything that is not a JWT", () => {
    const empty = { exp: null, sid: null, account: null, org: null, support: false };
    expect(readClaims("nope")).toEqual(empty);
    expect(readClaims("a.@@@.c")).toEqual(empty);
    expect(readClaims(`a.${Buffer.from("[1]").toString("base64url")}.c`)).toEqual(empty);
    expect(readClaims(fakeJwt({ exp: "x" }))).toEqual(empty);
  });
});

describe("session data", () => {
  it("creates data from tokens, with a short fallback when the token has no exp", () => {
    const data = createSessionData(tokens(), now, "es");
    expect(data).toMatchObject({
      v: 1,
      sid: "s-1",
      rt: "refresh-1",
      created: now,
      seen: now,
      locale: "es",
    });
    expect(createSessionData({ accessToken: "opaque", refreshToken: "r" }, now).atExp).toBe(
      Math.floor(now / 1000) + 300,
    );
    expect("locale" in createSessionData(tokens(), now)).toBe(false);
  });

  it("withTokens keeps the sign-in time and falls back to the old ids", () => {
    const data = createSessionData(tokens(), now);
    const next = withTokens(data, { accessToken: "opaque", refreshToken: "refresh-2" }, now + 5000);
    expect(next).toMatchObject({
      rt: "refresh-2",
      created: now,
      seen: now + 5000,
      sid: "s-1",
    });
    expect(next.atExp).toBe(Math.floor((now + 5000) / 1000) + 300);
  });

  it("asks for renewal when less than 60 seconds are left", () => {
    const data = createSessionData(tokens(Math.floor(now / 1000) + 61), now);
    expect(needsRenewal(data, now)).toBe(false);
    expect(needsRenewal(data, now + 2000)).toBe(true);
  });

  it("applies the absolute and idle caps", () => {
    const data = createSessionData(tokens(), now);
    expect(capReached(data, now)).toBeNull();
    expect(capReached(data, now + SESSION_LIMITS.idleSeconds * 1000)).toBe("expired_idle");
    expect(
      capReached({ ...data, seen: now + 1e10 }, now + SESSION_LIMITS.absoluteSeconds * 1000),
    ).toBe("expired_absolute");
  });

  it("touches at most every few minutes", () => {
    const data = createSessionData(tokens(), now);
    expect(shouldTouch(data, now + 1000)).toBe(false);
    expect(shouldTouch(data, now + SESSION_LIMITS.touchEverySeconds * 1000)).toBe(true);
    expect(touch(data, now + 9).seen).toBe(now + 9);
  });

  it("limits the cookie to the nearest cap", () => {
    const data = createSessionData(tokens(), now);
    expect(cookieLifetimeSeconds(data, now)).toBe(SESSION_LIMITS.idleSeconds);
    const old = {
      ...data,
      created: now - (SESSION_LIMITS.absoluteSeconds - 100) * 1000,
      seen: now,
    };
    expect(cookieLifetimeSeconds(old, now)).toBe(100);
    expect(
      cookieLifetimeSeconds({ ...old, created: now - SESSION_LIMITS.absoluteSeconds * 2000 }, now),
    ).toBe(1);
  });
});

describe("sealSession and openSession", () => {
  const keys = [key("v2"), key("v1")];

  it("round-trips", () => {
    const data = createSessionData(tokens(), now);
    const opened = openSession(sealSession(data, keys, now), keys, now + 1000);
    expect(opened).toEqual({ ok: true, value: { data, rotated: false } });
  });

  it("fails for a bad cookie, a bad shape and an ended session", () => {
    const data = createSessionData(tokens(), now);
    expect(openSession("garbage", keys, now)).toEqual({ ok: false, error: "malformed" });
    const wrongShape = seal("session", { v: 2 }, { keys, ttlSeconds: 60, now });
    expect(openSession(wrongShape, keys, now)).toEqual({ ok: false, error: "invalid" });
    const idle = seal(
      "session",
      { ...data, seen: now - SESSION_LIMITS.idleSeconds * 1000 - 1 },
      { keys, ttlSeconds: 60, now },
    );
    expect(openSession(idle, keys, now)).toEqual({ ok: false, error: "expired_idle" });
  });

  it("never stores a password or a code in the sealed data", () => {
    const data = createSessionData(tokens(), now);
    expect(Object.keys(data).sort()).toEqual(["at", "atExp", "created", "rt", "seen", "sid", "v"]);
  });
});

describe("why a session ended", () => {
  it("knows the two reasons of a company that the platform stopped", () => {
    expect(isCompanyEndReason("organization_suspended")).toBe(true);
    expect(isCompanyEndReason("organization_closed")).toBe(true);
    // 2.1p: a client space its agency paused ends the sessions inside it too
    expect(isCompanyEndReason("workspace_paused")).toBe(true);
    expect(isCompanyEndReason("invalid_token")).toBe(false);
    expect(isCompanyEndReason(undefined)).toBe(false);
  });

  it("turns each reason into the notice of the sign-in page, and nothing for any other end", () => {
    expect(endNoticeOf("organization_suspended")).toBe("suspended");
    expect(endNoticeOf("organization_closed")).toBe("closed");
    expect(endNoticeOf("workspace_paused")).toBe("paused");
    expect(endNoticeOf("refresh_rejected")).toBeNull();
    expect(endNoticeOf("expired_idle")).toBeNull();
  });
});
