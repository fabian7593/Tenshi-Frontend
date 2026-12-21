import { describe, expect, it } from "vitest";
import { decodeNeed, encodeNeed, NEED_COOKIE, needFromCookies, needOf, type Need } from "./index";
import type { ApiError } from "../tenshi/types";

const http = (
  status: number,
  data: unknown,
  extra: { message?: string | null; retryAfter?: number | null } = {},
): ApiError => ({
  kind: "http",
  status,
  requestId: "req-12345678",
  message: extra.message ?? null,
  retryAfter: extra.retryAfter ?? null,
  body: { status: { http_code: status }, data },
});

const NOW = new Date("2026-12-08T10:00:00.000Z");

describe("needOf (the one place that reads a 402 or a quota 429)", () => {
  it("a 402 with the reason of credits asks to buy credits", () => {
    expect(needOf(http(402, { reason: "insufficient_credits", available: 0 }))).toEqual({
      kind: "credits",
      cost: null,
      available: 0,
    });
  });

  it("keeps what the action costs, and what there is, when the refusal names one", () => {
    const refusal = (data: Record<string, unknown>) =>
      needOf(http(402, { reason: "insufficient_credits", ...data }));
    const none = { kind: "credits", cost: null, available: null };
    expect(refusal({ action: "product_description", credits: 5, available: 2 })).toEqual({
      kind: "credits",
      cost: 5,
      available: 2,
    });
    // Without an action the sheet cannot say "This action costs": the general text stays
    expect(refusal({ credits: 5 })).toEqual(none);
    expect(refusal({ action: "product_description" })).toEqual(none);
    expect(refusal({ action: "product_description", credits: 0, available: -1 })).toEqual(none);
    expect(refusal({ action: "product_description", credits: "5", available: "2" })).toEqual(none);
  });

  it("a person who does not fit in a plan paid per person asks for a seat, and in any other plan for another plan", () => {
    const refusal = { reason: "seats_limit", metric: "members", limit: 3, used: 3 };
    expect(needOf(http(402, { ...refusal, per_seat: true }))).toEqual({ kind: "seats" });
    expect(needOf(http(402, { ...refusal, per_seat: false }))).toEqual({
      kind: "upgrade",
      metric: "members",
      limit: 3,
      used: 3,
    });
  });

  it("a limit of the plan keeps the limit and how much is used, only when the refusal says both", () => {
    const refusal = {
      reason: "client_workspaces_limit",
      metric: "client_workspaces",
      plan: "agency",
    };
    expect(needOf(http(402, { ...refusal, limit: 3, used: 3 }))).toEqual({
      kind: "upgrade",
      metric: "client_workspaces",
      limit: 3,
      used: 3,
    });
    expect(needOf(http(402, { ...refusal, limit: 3 }))).toEqual({
      kind: "upgrade",
      metric: "client_workspaces",
    });
    expect(needOf(http(402, { ...refusal, limit: -1, used: "3" }))).toEqual({
      kind: "upgrade",
      metric: "client_workspaces",
    });
  });

  it("the text of the message is never read: only the reason decides", () => {
    const error = http(402, null, { message: "This needs 5 AI credits and 0 are available" });
    expect(needOf(error)).toEqual({ kind: "upgrade", metric: null });
  });

  it("any other 402 asks to change plan and keeps the metric when it is a clean name", () => {
    expect(
      needOf(
        http(402, {
          reason: "quota_exceeded",
          metric: "exports_per_month",
          limit: 5,
          resets_at: "2026-12-14T00:00:00.000Z",
        }),
      ),
    ).toEqual({
      kind: "upgrade",
      metric: "exports_per_month",
    });
    expect(needOf(http(402, { reason: "feature_not_in_plan" }))).toEqual({
      kind: "upgrade",
      metric: null,
    });
    expect(needOf(http(402, { metric: "not a metric!" }))).toEqual({
      kind: "upgrade",
      metric: null,
    });
    const plain = { ...http(402, null), body: "plain text" } as ApiError;
    expect(needOf(plain)).toEqual({
      kind: "upgrade",
      metric: null,
    });
  });

  it("a cap of the AI that is used up says whose cap, how much was used and when it starts again (not a plan)", () => {
    const capOf = (data: Record<string, unknown>) =>
      needOf(http(402, { reason: "credit_cap", ...data }), NOW);
    expect(
      capOf({
        cap: "wallet",
        source: "wallet",
        limit: 2000,
        used: 2000,
        resets_at: "2027-01-01T00:00:00.000Z",
      }),
    ).toEqual({
      kind: "cap",
      cap: "wallet",
      limit: 2000,
      used: 2000,
      resetsAt: "2027-01-01T00:00:00.000Z",
    });
    // The cap of the person (of their role or their own); 0 is "no AI", still a cap
    expect(capOf({ cap: "person", source: "role", limit: 0, used: 0 })).toEqual({
      kind: "cap",
      cap: "person",
      limit: 0,
      used: 0,
      resetsAt: null,
    });
    expect(capOf({ cap: "other", limit: -1, used: "x", resets_at: "soon" })).toEqual({
      kind: "cap",
      cap: "person",
      limit: null,
      used: null,
      resetsAt: null,
    });
  });

  it("a quota 429 says when the count starts again: resets_at of the backend, else Retry-After", () => {
    const quota = { reason: "quota_exceeded", metric: "exports", limit: 10 };
    expect(
      needOf(
        http(429, { ...quota, resets_at: "2026-12-09T00:00:00.000Z" }, { retryAfter: 60 }),
        NOW,
      ),
    ).toEqual({ kind: "wait", metric: "exports", resetsAt: "2026-12-09T00:00:00.000Z" });
    expect(needOf(http(429, { ...quota, resets_at: null }, { retryAfter: 3600 }), NOW)).toEqual({
      kind: "wait",
      metric: "exports",
      resetsAt: "2026-12-08T11:00:00.000Z",
    });
    expect(needOf(http(429, { reason: "quota_exceeded" }), NOW)).toEqual({
      kind: "wait",
      metric: null,
      resetsAt: null,
    });
  });

  it("a plain rate limit, other statuses and failures without an answer are not a need", () => {
    expect(needOf(http(429, null))).toBeNull();
    expect(needOf(http(429, { reason: "rate_limited" }, { retryAfter: 5 }))).toBeNull();
    expect(needOf(http(429, { reason: "provider_rate_limited" }))).toBeNull();
    expect(needOf(http(429, { metric: "exports" }))).toBeNull();
    expect(needOf(http(403, null))).toBeNull();
    expect(needOf({ kind: "timeout", requestId: "req-12345678", timeoutMs: 10 })).toBeNull();
  });
});

describe("the note in the cookie", () => {
  const all: Need[] = [
    { kind: "credits", cost: null, available: null },
    { kind: "credits", cost: 5, available: 2 },
    { kind: "credits", cost: 5, available: 0 },
    { kind: "credits", cost: 5, available: null, agency: "Agencia Horizonte" },
    { kind: "seats" },
    { kind: "upgrade", metric: "exports" },
    { kind: "upgrade", metric: null },
    { kind: "upgrade", metric: "client_workspaces", limit: 3, used: 3 },
    { kind: "upgrade", metric: "members", limit: 0, used: 0 },
    { kind: "wait", metric: "exports", resetsAt: "2026-12-09T00:00:00.000Z" },
    { kind: "wait", metric: null, resetsAt: null },
    { kind: "cap", cap: "wallet", limit: 2000, used: 1990, resetsAt: "2027-01-01T00:00:00.000Z" },
    { kind: "cap", cap: "person", limit: 0, used: 0, resetsAt: null },
  ];

  it("is written and read back the same", () => {
    for (const need of all) expect(decodeNeed(encodeNeed(need))).toEqual(need);
  });

  it("ignores what this module did not write", () => {
    for (const bad of [undefined, null, "", "other"]) expect(decodeNeed(bad)).toBeNull();
    expect(decodeNeed("wait~x~not-a-date")).toEqual({ kind: "wait", metric: "x", resetsAt: null });
    for (const bad of ["credits", "credits~-5~-1", "credits~1e9", "credits~0~x", "credits~<b>"])
      expect(decodeNeed(bad)).toEqual({ kind: "credits", cost: null, available: null });
    expect(decodeNeed("upgrade~../etc")).toEqual({ kind: "upgrade", metric: null });
    expect(decodeNeed("upgrade~members~3~x")).toEqual({ kind: "upgrade", metric: "members" });
    expect(decodeNeed("wait~~garbage")).toEqual({ kind: "wait", metric: null, resetsAt: null });
    expect(decodeNeed("cap~x~-1~<b>~soon")).toEqual({
      kind: "cap",
      cap: "person",
      limit: null,
      used: null,
      resetsAt: null,
    });
  });

  it("is found among the other cookies of the page", () => {
    const value = encodeURIComponent(encodeNeed({ kind: "upgrade", metric: "exports" }));
    expect(needFromCookies(`a=1; ${NEED_COOKIE}=${value}; b=2`)).toEqual({
      kind: "upgrade",
      metric: "exports",
    });
    expect(needFromCookies("a=1; b=2")).toBeNull();
    expect(needFromCookies(`${NEED_COOKIE}=%E0%A4%A`)).toBeNull();
  });
});
