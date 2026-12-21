import { describe, expect, it } from "vitest";
import {
  actionNameOf,
  adjustAttemptFor,
  historyHref,
  isDefaultRate,
  isFreeAction,
  ledgerTypeKey,
  ledgerUseOf,
  LEDGER_TYPES,
  nextExpiry,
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
  total: 1000,
  low: false,
  expiringSoon: [],
  paidByAgency: null,
  ...patch,
});

describe("the prices of the actions", () => {
  it("an action that is off, or costs 0, is free", () => {
    expect(isFreeAction({ isActive: true, credits: 5 })).toBe(false);
    expect(isFreeAction({ isActive: false, credits: 5 })).toBe(true);
    expect(isFreeAction({ isActive: true, credits: 0 })).toBe(true);
  });

  it("the name of an action comes from the price list, else the one it had, never its code", () => {
    const prices = [{ code: "product_description", name: "Write a product description" }];
    const name = (action: string | null, reason: string | null) =>
      actionNameOf({ action, reason }, prices);
    expect(name("product_description", "action:product_description")).toBe(
      "Write a product description",
    );
    expect(name("old_report", "Weekly report")).toBe("Weekly report");
    expect(name("old_report", "action:old_report")).toBeNull();
    expect(name("old_report", "old_report")).toBeNull();
    expect(name(null, "chat")).toBeNull();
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
    expect(LEDGER_TYPES).toHaveLength(9);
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

describe("what a movement was for", () => {
  const use = (type: string, reason: string | null = null, action: string | null = null) =>
    ledgerUseOf({ type, reason, action });

  it("turns the purpose of the call of the AI into words a person knows", () => {
    expect(use("consume", "chat ollama/qwen2.5:7b")).toBe("chat");
    expect(use("consume", "chat:web openai/gpt")).toBe("web");
    expect(use("consume", "customer_chat:search")).toBe("customerChat");
    expect(use("reserve", "agent:tools")).toBe("agent");
    expect(use("consume", "rag:ingest")).toBe("documents");
    expect(use("consume", "faq")).toBe("ai");
    expect(use("consume", null)).toBe("ai");
  });

  it("the rest is said by its type, and a correction keeps what the platform wrote", () => {
    expect(use("grant", "plan pro (month 3)")).toBe("plan");
    expect(use("purchase", "pack 3")).toBe("pack");
    expect(use("release", "the call never ended")).toBe("notUsed");
    expect(use("consume", "Weekly report", "weekly_report")).toBe("action");
    expect(use("adjust", "Sorry for the wait")).toBeNull();
  });
});

describe("the rates", () => {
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
