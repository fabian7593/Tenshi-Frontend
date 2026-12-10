import { describe, expect, it } from "vitest";
import {
  actionNameOf,
  adjustAttemptFor,
  historyHref,
  isDefaultRate,
  isFreeAction,
  isLowCredits,
  ledgerTypeKey,
  LEDGER_TYPES,
  nextExpiry,
  packCheckoutHref,
  parseAdjust,
  parseCredits,
  parseHistoryQuery,
  ringOf,
  shareOf,
  type WalletView,
} from "./rules";

const wallet = (patch: Partial<WalletView> = {}): WalletView => ({
  ownerType: "organization",
  ownerId: "org-1",
  balance: 1000,
  reserved: 100,
  available: 900,
  expiringSoon: [],
  ...patch,
});

describe("the prices of the actions", () => {
  it("an action that is off, or costs 0, is free", () => {
    expect(isFreeAction({ isActive: true, credits: 5 })).toBe(false);
    expect(isFreeAction({ isActive: false, credits: 5 })).toBe(true);
    expect(isFreeAction({ isActive: true, credits: 0 })).toBe(true);
  });

  it("the name of an action comes from the price list, else its code", () => {
    const prices = [{ code: "export_pdf", name: "Export to PDF" }];
    expect(actionNameOf("export_pdf", prices)).toBe("Export to PDF");
    expect(actionNameOf("old_report", prices)).toBe("old_report");
    expect(actionNameOf(null, prices)).toBeNull();
  });

  it("reads the credits a person wrote: a whole number from 0", () => {
    expect(parseCredits(" 5 ")).toBe(5);
    expect(parseCredits("0")).toBe(0);
    expect(parseCredits("１２")).toBe(12);
    for (const bad of ["", "-1", "1.5", "1,5", "abc", "9999999999"])
      expect(parseCredits(bad)).toBeNull();
  });
});

describe("the ring of the wallet", () => {
  it("splits what the backend says: free, expiring soon and reserved add up to the balance", () => {
    const ring = ringOf(
      wallet({ expiringSoon: [{ credits: 200, expiresAt: "2026-12-20T00:00:00Z" }] }),
    );
    expect(ring).toEqual({ reserved: 100, expiring: 200, free: 700, total: 1000 });
    expect(ring.free + ring.expiring + ring.reserved).toBe(ring.total);
  });

  it("never shows more expiring credits than the ones available", () => {
    const ring = ringOf(
      wallet({
        available: 50,
        reserved: 0,
        balance: 50,
        expiringSoon: [{ credits: 500, expiresAt: "2026-12-20T00:00:00Z" }],
      }),
    );
    expect(ring).toEqual({ reserved: 0, expiring: 50, free: 0, total: 50 });
  });

  it("an empty wallet is all zeros and has no share", () => {
    const ring = ringOf(wallet({ balance: 0, reserved: 0, available: 0 }));
    expect(ring).toEqual({ reserved: 0, expiring: 0, free: 0, total: 0 });
    expect(shareOf(0, ring.total)).toBe(0);
    expect(shareOf(25, 200)).toBe(12.5);
  });

  it("the next expiry is the nearest date", () => {
    const next = nextExpiry({
      expiringSoon: [
        { credits: 5, expiresAt: "2026-12-30T00:00:00Z" },
        { credits: 7, expiresAt: "2026-12-10T00:00:00Z" },
      ],
    });
    expect(next?.credits).toBe(7);
    expect(nextExpiry({ expiringSoon: [] })).toBeNull();
  });
});

describe("the history", () => {
  it("knows the eight kinds and writes an unknown one as an adjustment", () => {
    expect(LEDGER_TYPES).toHaveLength(8);
    expect(ledgerTypeKey("consume")).toBe("consume");
    expect(ledgerTypeKey("something_new")).toBe("adjust");
  });

  it("the chips and the pages live in the address", () => {
    expect(historyHref(null, 1)).toBe("/credits");
    expect(historyHref("purchase", 1)).toBe("/credits?type=purchase");
    expect(historyHref("purchase", 3)).toBe("/credits?type=purchase&page=3");
    expect(historyHref(null, 2)).toBe("/credits?page=2");
  });

  it("reads only a known type and a sane page", () => {
    expect(parseHistoryQuery({ type: "refund", page: "2" })).toEqual({ type: "refund", page: 2 });
    expect(parseHistoryQuery({ type: "nope", page: "0" })).toEqual({ type: null, page: 1 });
    expect(parseHistoryQuery({ page: "abc" })).toEqual({ type: null, page: 1 });
    expect(parseHistoryQuery({ type: ["grant", "x"] }).type).toBe("grant");
  });
});

describe("low credits and packs", () => {
  it("is low under 10 % of the last pack, and never without a pack to compare to", () => {
    expect(isLowCredits(49, 500)).toBe(true);
    expect(isLowCredits(50, 500)).toBe(false);
    expect(isLowCredits(0, null)).toBe(false);
    expect(isLowCredits(0, 0)).toBe(false);
  });

  it("a pack is bought in the checkout of the plans", () => {
    expect(packCheckoutHref(7)).toBe("/billing/checkout?kind=pack&price=7");
  });

  it("the default rate is the one of any provider and any model", () => {
    expect(isDefaultRate({ provider: "*", model: "*" })).toBe(true);
    expect(isDefaultRate({ provider: "*", model: "gpt" })).toBe(false);
  });
});

describe("the adjust", () => {
  it("needs a whole number other than 0 and a reason", () => {
    expect(parseAdjust("500", "gift")).toEqual({ ok: true, amount: 500, reason: "gift" });
    expect(parseAdjust("+20", " fix ")).toEqual({ ok: true, amount: 20, reason: "fix" });
    expect(parseAdjust("-200", "refund of a test")).toEqual({
      ok: true,
      amount: -200,
      reason: "refund of a test",
    });
    expect(parseAdjust("0", "x")).toEqual({ ok: false, problem: "amount" });
    expect(parseAdjust("1.5", "x")).toEqual({ ok: false, problem: "amount" });
    expect(parseAdjust("", "x")).toEqual({ ok: false, problem: "amount" });
    expect(parseAdjust("10", "   ")).toEqual({ ok: false, problem: "reason" });
    expect(parseAdjust("10", "x".repeat(251))).toEqual({ ok: false, problem: "reason" });
  });

  it("keeps the key of the same attempt and makes a new one for other data", () => {
    let made = 0;
    const make = () => `key-${String(++made)}`;
    const first = adjustAttemptFor(null, "10", "gift", make);
    expect(first.key).toBe("key-1");
    // The answer was lost: pressing again sends the same key
    expect(adjustAttemptFor(first, "10", "gift", make).key).toBe("key-1");
    // Other data is another attempt
    expect(adjustAttemptFor(first, "20", "gift", make).key).toBe("key-2");
    expect(adjustAttemptFor(first, "10", "other reason", make).key).toBe("key-3");
  });
});
