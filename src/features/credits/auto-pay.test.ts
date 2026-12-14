import { describe, expect, it } from "vitest";
import {
  autoPayChanged,
  autoPayDraftOf,
  checkAutoPay,
  monthlyMost,
  overageCost,
  readCount,
  type AutoPayView,
} from "./auto-pay";
import type { PackView } from "./rules";

const pack = (id: number, credits: number, price: number): PackView => ({
  id,
  name: `Pack ${String(id)}`,
  credits,
  price,
  currency: "USD",
  isActive: true,
  sortOrder: id,
});
const PACKS = [pack(1, 1000, 1000), pack(2, 5000, 4000)];

const view = (over: Partial<AutoPayView> = {}): AutoPayView => ({
  mode: null,
  active: false,
  paused: false,
  pauseReason: null,
  packId: null,
  threshold: 0,
  maxPerMonth: 0,
  overageLimit: 0,
  owed: 0,
  chargesThisMonth: 0,
  topUpAvailable: true,
  topUpMax: 10,
  overageAvailable: true,
  overagePlanMax: 3000,
  card: { brand: "visa", last4: "4242", chargeable: true },
  ...over,
});

describe("readCount", () => {
  it("reads whole numbers above 0, grouped by three in any language", () => {
    expect(readCount("")).toBeNull();
    expect(readCount(" 250 ")).toBe(250);
    expect(readCount("1.500")).toBe(1500);
    expect(readCount("2,000")).toBe(2000);
    expect(readCount("0")).toBeUndefined();
    expect(readCount("1.5")).toBeUndefined();
    expect(readCount("-3")).toBeUndefined();
  });
});

describe("autoPayDraftOf", () => {
  it("suggests the first pack, a tenth of it and three purchases when nothing was saved", () => {
    expect(autoPayDraftOf(view(), PACKS)).toEqual({
      mode: "off",
      packId: "1",
      threshold: "100",
      maxPerMonth: 3,
      overageLimit: "1000",
    });
  });

  it("keeps what was saved, and a turned-off choice keeps its numbers", () => {
    const saved = view({
      mode: "top_up",
      active: true,
      packId: 2,
      threshold: 400,
      maxPerMonth: 2,
    });
    expect(autoPayDraftOf(saved, PACKS)).toMatchObject({
      mode: "top_up",
      packId: "2",
      threshold: "400",
      maxPerMonth: 2,
    });
    expect(autoPayDraftOf({ ...saved, active: false }, PACKS).mode).toBe("off");
  });
});

describe("checkAutoPay", () => {
  it("turns the top-up into the body of the backend", () => {
    const draft = { ...autoPayDraftOf(view(), PACKS), mode: "top_up" as const };
    expect(checkAutoPay(draft, view(), PACKS)).toEqual({
      ok: true,
      body: { mode: "top_up", pack_id: 1, threshold: 100, max_per_month: 3 },
    });
  });

  it("off is a DELETE", () => {
    expect(checkAutoPay(autoPayDraftOf(view(), PACKS), view(), PACKS)).toEqual({
      ok: true,
      body: null,
    });
  });

  it("refuses an empty threshold, a decimal and more than the plan lends", () => {
    const base = autoPayDraftOf(view(), PACKS);
    expect(checkAutoPay({ ...base, mode: "top_up", threshold: "" }, view(), PACKS)).toEqual({
      ok: false,
      issues: [{ field: "threshold", code: "required" }],
    });
    expect(checkAutoPay({ ...base, mode: "top_up", threshold: "1.5" }, view(), PACKS)).toEqual({
      ok: false,
      issues: [{ field: "threshold", code: "whole" }],
    });
    expect(checkAutoPay({ ...base, mode: "overage", overageLimit: "5000" }, view(), PACKS)).toEqual(
      { ok: false, issues: [{ field: "overageLimit", code: "max", max: 3000 }] },
    );
    expect(checkAutoPay({ ...base, mode: "top_up", maxPerMonth: 11 }, view(), PACKS)).toEqual({
      ok: false,
      issues: [{ field: "maxPerMonth", code: "max", max: 10 }],
    });
  });

  it("turns the overage into the body of the backend", () => {
    const draft = { ...autoPayDraftOf(view(), PACKS), mode: "overage" as const, packId: "2" };
    expect(checkAutoPay({ ...draft, overageLimit: "2.500" }, view(), PACKS)).toEqual({
      ok: true,
      body: { mode: "overage", pack_id: 2, overage_limit: 2500 },
    });
  });
});

describe("money and changes", () => {
  it("writes the most a month and the overage at the price per credit, rounded up", () => {
    expect(monthlyMost(PACKS[1] ?? pack(0, 1, 1), 3)).toBe(12000);
    expect(overageCost(pack(1, 3000, 1000), 1000)).toBe(334);
    expect(overageCost(pack(1, 0, 1000), 10)).toBe(0);
  });

  it("only a different choice or number turns Save on", () => {
    const saved = autoPayDraftOf(view(), PACKS);
    expect(autoPayChanged(saved, saved)).toBe(false);
    expect(autoPayChanged({ ...saved, threshold: "5" }, saved)).toBe(false);
    expect(autoPayChanged({ ...saved, mode: "top_up" }, saved)).toBe(true);
    const topUp = { ...saved, mode: "top_up" as const };
    expect(autoPayChanged({ ...topUp, maxPerMonth: 4 }, topUp)).toBe(true);
    expect(autoPayChanged({ ...topUp, overageLimit: "9" }, topUp)).toBe(false);
  });
});
