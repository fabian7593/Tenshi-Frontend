import { describe, expect, it } from "vitest";
import {
  aiBody,
  aiDraftOf,
  aiIssues,
  EMPTY_AI,
  rolloverTimes,
  worstCase,
  type MarginsView,
} from "./plan-ai";
import { draftIssues, draftOf, EMPTY_DRAFT, planBody } from "./plan-draft";
import type { PlanView } from "./plan-rules";

const plan: PlanView = {
  id: 2,
  code: "pro",
  name: "Pro",
  description: null,
  isDefault: false,
  isPublic: true,
  status: "active",
  prices: [],
  features: ["branding", "ai_advanced", "ai_agents", "ai_share"],
  limits: [
    { metric: "members", limit: 10, period: "lifetime" },
    { metric: "rag.documents", limit: 200, period: "lifetime" },
    { metric: "rag.storage_mb", limit: 1000, period: "lifetime" },
  ],
  credits: [
    { type: "ai", credits: 5000, rolloverMax: 5000, overageMax: 0 },
    { type: "exports", credits: 30, rolloverMax: 30, overageMax: 10 },
  ],
  activeSubscribers: 0,
  trialSubscribers: 0,
  translations: {},
};

describe("the AI of a plan in the editor", () => {
  it("reads the AI keys out of the generic lists, and puts them back unchanged", () => {
    const draft = draftOf(plan);
    expect(draft.ai).toEqual({
      advanced: true,
      pieces: ["agents", "share"],
      credits: "5000",
      rollover: "5000",
      overage: "",
      documents: "200",
      storageMb: "1000",
    });
    expect(draft.features).toEqual(["branding"]);
    expect(draft.limits.map((row) => row.name)).toEqual(["members"]);
    expect(draft.credits.map((row) => row.type)).toEqual(["exports"]);
    expect(draftIssues({ ...draft, name: "Pro" }, false)).toEqual([]);
    const body = planBody(draft, false);
    expect(body.features).toEqual(["branding", "ai_advanced", "ai_agents", "ai_share"]);
    expect(body.limits).toEqual({ members: 10, "rag.documents": 200, "rag.storage_mb": 1000 });
    expect(body.credits).toEqual({ exports: 30, ai: 5000 });
    // What is kept and owed of the other credits goes back as it was: the backend sets them all at once
    expect(body.credits_rollover).toEqual({ exports: 30, ai: 5000 });
    expect(body.credits_overage).toEqual({ exports: 10, ai: 0 });
  });

  it("a plan without AI sends nothing of it, and empty fields mean no credits and no limit", () => {
    expect(aiBody(EMPTY_AI)).toEqual({
      features: [],
      limits: {},
      credits: {},
      rollover: {},
      overage: {},
    });
    expect(aiDraftOf({ features: [], limits: [], credits: [] })).toEqual(EMPTY_AI);
    // 0 credits is a value; nothing can be kept or owed of credits the plan does not give
    expect(aiBody({ ...EMPTY_AI, credits: "0", rollover: "100" })).toEqual({
      features: [],
      limits: {},
      credits: { ai: 0 },
      rollover: {},
      overage: {},
    });
  });

  it("refuses numbers that are not whole, and an AI key typed in a generic list", () => {
    expect(aiIssues({ ...EMPTY_AI, credits: "1.5", documents: "-1", storageMb: "abc" })).toEqual([
      { field: "ai.credits", code: "invalid" },
      { field: "ai.documents", code: "invalid" },
      { field: "ai.storageMb", code: "invalid" },
    ]);
    const typed = { ...EMPTY_DRAFT, name: "Pro", code: "pro", features: ["ai_advanced"] };
    expect(draftIssues(typed, true)).toEqual([{ field: "features", code: "duplicate" }]);
  });

  it("says how many months a plan keeps", () => {
    expect(rolloverTimes({ credits: "1000", rollover: "1000" })).toBe(2);
    expect(rolloverTimes({ credits: "1000", rollover: "" })).toBeNull();
    expect(rolloverTimes({ credits: "", rollover: "500" })).toBeNull();
  });
});

describe("can this plan lose money? (the rule of the backend)", () => {
  const margins: MarginsView = { worstUsdPerCredit: 0.0005, planMaxPercent: 35, plan: null };
  const ai = (credits: string, advanced = false) => ({ ...EMPTY_AI, credits, advanced });

  it("nothing to check without credits, and a free plan uses only the free models", () => {
    expect(worstCase(ai(""), margins, 29)).toEqual({ kind: "none" });
    expect(worstCase(ai("0"), margins, 29)).toEqual({ kind: "none" });
    expect(worstCase(ai("5000"), margins, 0)).toEqual({ kind: "free" });
  });

  it("the credits all spent in the most expensive model, against the price of a period", () => {
    const good = worstCase(ai("15000"), margins, 29);
    expect(good).toMatchObject({ kind: "checked", ok: true, maxPercent: 35 });
    expect(good.kind === "checked" ? good.costUsd : 0).toBeCloseTo(7.5);
    expect(good.kind === "checked" ? good.percent : 0).toBeCloseTo(25.86, 1);
    expect(worstCase(ai("30000"), margins, 29)).toMatchObject({ kind: "checked", ok: false });
  });

  it("a saved plan uses the cost of a credit of its own level", () => {
    const saved: MarginsView = {
      ...margins,
      plan: {
        priceUsd: 29,
        lifetime: false,
        credits: 20000,
        maxAiCostUsd: 2,
        advancedAi: false,
        freeModelsOnly: false,
      },
    };
    expect(worstCase(ai("20000"), saved, 29)).toMatchObject({
      kind: "checked",
      costUsd: 2,
      ok: true,
    });
    // Turning the advanced level on: the worst model of all
    expect(worstCase(ai("20000", true), saved, 29)).toMatchObject({ kind: "checked", costUsd: 10 });
  });

  it("a price paid once, or in a currency without a rate, cannot be checked here", () => {
    const lifetime: MarginsView = {
      ...margins,
      plan: {
        priceUsd: 99,
        lifetime: true,
        credits: 0,
        maxAiCostUsd: 0,
        advancedAi: false,
        freeModelsOnly: false,
      },
    };
    expect(worstCase(ai("1000"), lifetime, 99)).toMatchObject({ kind: "lifetime" });
    expect(worstCase(ai("1000"), margins, null)).toMatchObject({ kind: "unknown_price" });
  });
});
