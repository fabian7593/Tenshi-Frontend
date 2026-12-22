import { describe, expect, it } from "vitest";
import {
  checkPrice,
  draftIssues,
  EMPTY_DRAFT,
  EMPTY_PRICE,
  isAgencyPlan,
  planBody,
  priceDraftOf,
  readerTexts,
  type PlanDraft,
  type PriceDraft,
} from "./plan-draft";

const valid: PlanDraft = {
  ...EMPTY_DRAFT,
  name: "Pro",
  code: "pro",
  limits: [{ name: "exports", period: "month", limit: "50" }],
  features: ["branding"],
};
const context = { planId: 7, currency: "USD", decimal: "." as const, digits: 2 };
const price = (patch: Partial<PriceDraft>): PriceDraft => ({
  ...EMPTY_PRICE,
  amount: "19.99",
  ...patch,
});

describe("draftIssues", () => {
  it("each wrong limit is told on its own, and a credit left empty is not sent", () => {
    const wrong = { ...valid, limits: [{ name: "exports", period: "month" as const, limit: "" }] };
    expect(draftIssues(wrong, true)).toEqual([
      { field: "limits.exports_per_month", code: "required" },
    ]);
    const empty = { ...valid, credits: [{ type: "sms", credits: "" }] };
    expect(draftIssues(empty, true)).toEqual([]);
    expect(planBody(empty, true).credits).toEqual({});
  });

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
    const bad = { ...valid, limits: [{ name: "exports", period: "month" as const, limit: "5.5" }] };
    expect(draftIssues(bad, true).length).toBeGreaterThan(0);
  });
});

describe("planBody", () => {
  it("sends the period inside the metric and leaves the code out when editing", () => {
    const body = planBody(valid, true);
    expect(body.code).toBe("pro");
    expect(body.limits).toEqual({ exports_per_month: 50 });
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

describe("isAgencyPlan", () => {
  it("is a plan whose limits give client workspaces", () => {
    expect(isAgencyPlan([{ metric: "members" }, { metric: "client_workspaces" }])).toBe(true);
    expect(isAgencyPlan([{ metric: "members" }])).toBe(false);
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
      per_seat: false,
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

  it("says whether it is per person, and never for a price paid once", () => {
    const person = checkPrice(price({ amount: "7", perSeat: true }), context);
    expect(person.ok && person.body).toMatchObject({ amount: 700, per_seat: true });
    expect(person.ok && person.preview.perSeat).toBe(true);
    // Whoever chose "per person" first and "paid once" after: the price is per company
    const once = checkPrice(price({ type: "lifetime", perSeat: true }), context);
    expect(once.ok && once.body.per_seat).toBe(false);
    expect(once.ok && once.preview.perSeat).toBe(false);
  });

  it("keeps a price per person as it is when it is opened to be changed", () => {
    const made = checkPrice(price({ amount: "7", perSeat: true }), context);
    expect(made.ok && priceDraftOf(made.preview, ".")).toMatchObject({
      amount: "7.00",
      perSeat: true,
    });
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

describe("readerTexts", () => {
  const draft: PlanDraft = { ...EMPTY_DRAFT, name: "Pro", description: "For a growing team" };
  it("takes the translation of the language of the page", () => {
    const shown = readerTexts(draft, { name: "Pro", description: "Para un equipo que crece" });
    expect(shown.description).toBe("Para un equipo que crece");
  });
  it("keeps the original where the translation is empty", () => {
    const shown = readerTexts(draft, { name: " ", description: "" });
    expect([shown.name, shown.description]).toEqual(["Pro", "For a growing team"]);
  });
});
