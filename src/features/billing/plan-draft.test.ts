import { describe, expect, it } from "vitest";
import {
  checkPrice,
  draftIssues,
  EMPTY_DRAFT,
  EMPTY_PRICE,
  planBody,
  type PlanDraft,
  type PriceDraft,
} from "./plan-draft";

const valid: PlanDraft = {
  ...EMPTY_DRAFT,
  name: "Pro",
  code: "pro",
  limits: [{ name: "matches", period: "week", limit: "50" }],
  features: ["email_alerts"],
};
const context = { planId: 7, currency: "USD", decimal: "." as const, digits: 2 };
const price = (patch: Partial<PriceDraft>): PriceDraft => ({
  ...EMPTY_PRICE,
  amount: "19.99",
  ...patch,
});

describe("draftIssues", () => {
  it("accepts a complete plan", () => {
    expect(draftIssues(valid, true)).toEqual([]);
  });

  it("asks for a name and a well formed code only when the plan is new", () => {
    const fields = (draft: PlanDraft, creating: boolean) =>
      draftIssues(draft, creating).map((item) => item.field);
    expect(fields({ ...valid, name: " ", code: "" }, true)).toEqual(["name", "code"]);
    expect(fields({ ...valid, code: "Pro Plan" }, true)).toEqual(["code"]);
    expect(fields({ ...valid, code: "" }, false)).toEqual([]);
  });

  it("refuses a limit that is not a whole number", () => {
    const bad = { ...valid, limits: [{ name: "matches", period: "week" as const, limit: "5.5" }] };
    expect(draftIssues(bad, true).length).toBeGreaterThan(0);
  });
});

describe("planBody", () => {
  it("sends the period inside the metric and leaves the code out when editing", () => {
    const body = planBody(valid, true);
    expect(body.code).toBe("pro");
    expect(body.limits).toEqual({ matches_per_week: 50 });
    expect(planBody(valid, false)).not.toHaveProperty("code");
  });

  it("sends a total limit with no suffix and an empty description as null", () => {
    const body = planBody(
      { ...valid, limits: [{ name: "seats", period: "lifetime", limit: "3" }] },
      true,
    );
    expect(body.limits).toEqual({ seats: 3 });
    expect(body.description).toBeNull();
  });
});

describe("checkPrice", () => {
  it("converts the amount once and keeps only the fields of the type", () => {
    const result = checkPrice(price({ trialDays: "14" }), context);
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.body).toEqual({
      plan_id: 7,
      type: "recurring",
      amount: 1999,
      currency: "USD",
      interval: "month",
      interval_count: 1,
      trial_days: 14,
    });
  });

  it("leaves out the interval of a lifetime price and the trial of one that is not recurring", () => {
    const result = checkPrice(price({ type: "lifetime", trialDays: "30" }), context);
    expect(result.ok && result.body).toMatchObject({ type: "lifetime", trial_days: 0 });
    expect(result.ok && "interval" in result.body).toBe(false);
  });

  it("asks for the periods of a prepaid price", () => {
    const result = checkPrice(price({ type: "prepaid", periodCount: "6" }), context);
    expect(result.ok && result.body.period_count).toBe(6);
    expect(checkPrice(price({ type: "prepaid", periodCount: "0" }), context).ok).toBe(false);
  });

  it("refuses an empty, zero or too precise amount", () => {
    for (const amount of ["", "0", "abc", "1.999"])
      expect(checkPrice(price({ amount }), context).ok).toBe(false);
  });
});
