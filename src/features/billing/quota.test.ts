import { describe, expect, it } from "vitest";
import { failureOf } from "./failure";
import { quotaNoticeOf, type QuotaFailure } from "./quota";

const http = (status: number, data: unknown = null): QuotaFailure => ({
  kind: "http",
  status,
  body: { status: { http_code: status }, data, info: "INTERNAL-ONLY text" },
});

describe("quotaNoticeOf", () => {
  it("offers a better plan on a 402, with the metric the backend named", () => {
    expect(
      quotaNoticeOf(http(402, { reason: "quota_exceeded", metric: "exports_per_month" })),
    ).toEqual({
      kind: "upgrade",
      metric: "exports_per_month",
    });
    expect(quotaNoticeOf(http(402))).toEqual({ kind: "upgrade", metric: null });
  });

  it("only says to wait on a 429 about a quota (no better plan exists)", () => {
    expect(quotaNoticeOf(http(429, { reason: "quota_exceeded", metric: "exports" }))).toEqual({
      kind: "wait",
      metric: "exports",
    });
    expect(quotaNoticeOf(http(429, { reason: "quota_exceeded" }))).toEqual({
      kind: "wait",
      metric: null,
    });
  });

  it("leaves the plain rate limit and other failures alone", () => {
    expect(quotaNoticeOf(http(429))).toBeNull();
    expect(quotaNoticeOf(http(429, { reason: "rate_limited" }))).toBeNull();
    expect(quotaNoticeOf(http(500))).toBeNull();
    expect(quotaNoticeOf({ kind: "timeout" })).toBeNull();
  });

  it("does not take the credits of the AI for a quota of the plan", () => {
    expect(quotaNoticeOf(http(402, { reason: "insufficient_credits" }))).toBeNull();
  });

  it("offers more seats, not another plan, when the plan is paid per person", () => {
    const refusal = { reason: "seats_limit", metric: "members" };
    expect(quotaNoticeOf(http(402, { ...refusal, per_seat: true }))).toEqual({ kind: "seats" });
    expect(quotaNoticeOf(http(402, { ...refusal, per_seat: false }))).toEqual({
      kind: "upgrade",
      metric: "members",
    });
  });

  it("ignores a metric name that is not a plain key", () => {
    expect(quotaNoticeOf(http(402, { metric: "<script>" }))).toEqual({
      kind: "upgrade",
      metric: null,
    });
  });
});

describe("failureOf", () => {
  it("keeps the codes and adds the notice only for a quota", () => {
    const error = {
      kind: "http" as const,
      status: 402,
      requestId: "r1",
      message: null,
      retryAfter: null,
      body: { data: { reason: "quota_exceeded", metric: "projects" } },
    };
    const failure = failureOf(error);
    expect(failure.quota).toEqual({ kind: "upgrade", metric: "projects" });
    expect(failure.view.kind).toBeDefined();
    expect(failureOf({ ...error, status: 400 }).quota).toBeUndefined();
  });
});
