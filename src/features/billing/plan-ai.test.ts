import { describe, expect, it } from "vitest";
import en from "./messages/en.json";
import es from "./messages/es.json";
import ja from "./messages/ja.json";
import ptBR from "./messages/pt-BR.json";
import zhCN from "./messages/zh-CN.json";
import {
  ADVANCED_FEATURE,
  AI_PLAN_PIECES,
  aiBody,
  aiDraftOf,
  aiIssues,
  EMPTY_AI,
  pieceFeature,
  RAG_DOCUMENTS,
  RAG_STORAGE_MB,
  rolloverTimes,
  worstCase,
  type MarginsView,
  cheapestMonthUsd,
  planMoney,
} from "./plan-ai";
import type { PriceView } from "./plan-rules";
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
    // The people have a field of their own (3.1.27)
    expect([draft.members, draft.clientWorkspaces, draft.limits]).toEqual(["10", "", []]);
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
  const margins: MarginsView = {
    worstUsdPerCredit: 0.0005,
    worstUsdPerCreditStandard: 0.0005,
    planMaxPercent: 35,
    plan: null,
  };
  const ai = (credits: string, advanced = false) => ({ ...EMPTY_AI, credits, advanced });
  const at = (monthUsd: number | null, lifetime = false) => ({ monthUsd, lifetime });

  it("nothing to check without credits, and a free plan uses only the free models", () => {
    expect(worstCase(ai(""), margins, at(29))).toEqual({ kind: "none" });
    expect(worstCase(ai("0"), margins, at(29))).toEqual({ kind: "none" });
    expect(worstCase(ai("5000"), margins, at(0))).toEqual({ kind: "free" });
  });

  it("the credits all spent in the most expensive model, against the price of a period", () => {
    const good = worstCase(ai("15000"), margins, at(29));
    expect(good).toMatchObject({ kind: "checked", ok: true, maxPercent: 35 });
    expect(good.kind === "checked" ? good.costUsd : 0).toBeCloseTo(7.5);
    expect(good.kind === "checked" ? good.percent : 0).toBeCloseTo(25.86, 1);
    expect(worstCase(ai("30000"), margins, at(29))).toMatchObject({ kind: "checked", ok: false });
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
    expect(worstCase(ai("20000"), saved, at(29))).toMatchObject({
      kind: "checked",
      costUsd: 2,
      ok: true,
    });
    // Turning the advanced level on: the worst model of all
    expect(worstCase(ai("20000", true), saved, at(29))).toMatchObject({
      kind: "checked",
      costUsd: 10,
    });
  });

  it("a new plan without the advanced level never counts the models it cannot reach", () => {
    const levels: MarginsView = { ...margins, worstUsdPerCreditStandard: 0.0001 };
    expect(worstCase(ai("30000"), levels, at(29))).toMatchObject({ ok: true });
    expect(worstCase(ai("30000", true), levels, at(29))).toMatchObject({ ok: false });
  });

  it("a price paid once is refused, also when its month is worth 0, as the backend says it", () => {
    for (const month of [0, 99])
      expect(worstCase(ai("1000"), margins, at(month, true))).toEqual({
        kind: "lifetime",
        costUsd: 0.5,
      });
    expect(worstCase(ai(""), margins, at(0, true))).toEqual({ kind: "none" });
    // An app whose models cost nothing can sell it
    const free: MarginsView = {
      ...margins,
      worstUsdPerCredit: 0,
      worstUsdPerCreditStandard: 0,
    };
    expect(worstCase(ai("1000"), free, at(0, true))).toEqual({ kind: "no_cost" });
  });

  it("a price in a currency without a rate cannot be checked here", () => {
    expect(worstCase(ai("1000"), margins, at(null))).toMatchObject({ kind: "unknown_price" });
  });
});

describe("cheapestMonthUsd (3.1.27)", () => {
  const price = (patch: Partial<PriceView>): PriceView => ({
    id: 1,
    type: "recurring",
    amount: 2000,
    perSeat: false,
    currency: "USD",
    interval: "month",
    intervalCount: 1,
    periodCount: null,
    trialDays: 0,
    status: "active",
    ...patch,
  });

  it("is what a month of the cheapest price on sale leaves, because a year gives its credits every month", () => {
    const year = price({ interval: "year", amount: 12_000 });
    expect(cheapestMonthUsd([price({}), year])).toBe(10);
    expect(cheapestMonthUsd([price({}), { ...year, status: "archived" }])).toBe(20);
    expect(cheapestMonthUsd([price({ type: "prepaid", periodCount: 6, amount: 9000 })])).toBe(15);
  });

  it("is 0 without a price, and not known in another currency", () => {
    expect(cheapestMonthUsd([])).toBe(0);
    expect(cheapestMonthUsd([price({ currency: "CRC" })])).toBeNull();
  });
});

describe("planMoney: the prices and the discounts that are being typed", () => {
  const price = (patch: Partial<PriceView> = {}): PriceView => ({
    id: 1,
    type: "recurring",
    amount: 2000,
    perSeat: false,
    currency: "USD",
    interval: "month",
    intervalCount: 1,
    periodCount: null,
    trialDays: 0,
    status: "active",
    ...patch,
  });
  const year = (amount: number, currency = "USD") => price({ interval: "year", amount, currency });
  const once = price({ type: "lifetime", interval: null, amount: 9900 });
  const saved = (priceUsd: number | null, lifetime = false) => ({
    priceUsd,
    lifetime,
    credits: 1000,
    maxAiCostUsd: 1,
    advancedAi: false,
    freeModelsOnly: false,
  });

  it("a new plan: the cheapest month of what is typed, or a price paid once", () => {
    expect(planMoney([price()], [year(12000)], null)).toEqual({ monthUsd: 10, lifetime: false });
    expect(planMoney([], [], null)).toEqual({ monthUsd: 0, lifetime: false });
    expect(planMoney([once], [], null)).toEqual({ monthUsd: 0, lifetime: true });
    expect(planMoney([{ ...once, status: "archived" }], [], null).lifetime).toBe(false);
  });

  it("a saved plan: what the backend says, lowered by the discount that is typed", () => {
    expect(planMoney([price()], [], saved(20)).monthUsd).toBe(20);
    expect(planMoney([price()], [year(12000)], saved(20)).monthUsd).toBe(10);
    // A discount smaller than one on sale changes nothing
    expect(planMoney([price(), year(12000)], [year(18000)], saved(10)).monthUsd).toBe(10);
    // Another currency: the backend knows its rate, and the discount is the same part of it
    const crc = price({ currency: "CRC", amount: 1_000_000 });
    expect(planMoney([crc], [year(6_000_000, "CRC")], saved(20)).monthUsd).toBe(10);
    expect(planMoney([crc], [year(6_000_000, "CRC")], saved(null)).monthUsd).toBeNull();
    expect(planMoney([price(), once], [], saved(0, true)).lifetime).toBe(true);
  });
});

describe("what the price card calls the AI of a plan", () => {
  it("has a name for every piece and limit in the five languages, never the key of the backend", () => {
    for (const texts of [en, es, ja, ptBR, zhCN]) {
      const { features, metrics } = texts.billing.card;
      const named: Record<string, string> = features;
      for (const feature of [ADVANCED_FEATURE, ...AI_PLAN_PIECES.map(pieceFeature)])
        expect(named[feature], feature).toBeTruthy();
      const limits: Record<string, string> = metrics.rag;
      for (const metric of [RAG_DOCUMENTS, RAG_STORAGE_MB])
        expect(limits[metric.replace("rag.", "")], metric).toBeTruthy();
    }
  });
});
