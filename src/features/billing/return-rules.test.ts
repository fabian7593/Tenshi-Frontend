import { describe, expect, it } from "vitest";
import {
  isReference,
  METHOD_RETURN_KEYS,
  pollDelayMs,
  returnParamsOf,
  returnViewOf,
  shouldPoll,
  waitLeftMs,
} from "./return-rules";

describe("the way back from the hosted page", () => {
  it("sends on only the five keys of Tilopay, as short texts", () => {
    const query = {
      token: "tok",
      code: "1",
      brand: "visa",
      crd: "abc",
      "last-digits": "4242",
      payment: "PAY-ABCD1234",
      evil: "x",
      long: "y",
    };
    expect(returnParamsOf(query)).toEqual({
      token: "tok",
      code: "1",
      brand: "visa",
      crd: "abc",
      "last-digits": "4242",
    });
    expect(returnParamsOf({ token: "x".repeat(201), code: ["1", "2"], brand: "" })).toEqual({
      code: "1",
    });
    expect(returnParamsOf({ payment: "PAY-ABCD1234" })).toEqual({});
  });

  it("adds the expiry and the wallet when a payment method is saved", () => {
    const query = {
      added: "7",
      token: "tok",
      exp_month: "12",
      exp_year: "2030",
      wallet: "google_pay",
    };
    expect(returnParamsOf(query, METHOD_RETURN_KEYS)).toEqual({
      token: "tok",
      exp_month: "12",
      exp_year: "2030",
      wallet: "google_pay",
    });
    expect(returnParamsOf(query)).toEqual({ token: "tok" });
  });

  it("accepts only a reference made like the backend makes them", () => {
    expect(isReference("PAY-ABCD1234")).toBe(true);
    expect(isReference("pay-abcd1234")).toBe(false);
    expect(isReference("PAY-")).toBe(false);
    expect(isReference("../../x")).toBe(false);
    expect(isReference(undefined)).toBe(false);
  });
});

describe("a try the provider refused while the payment still waits", () => {
  it("is not an end: the person may try again in the same payment", () => {
    for (const status of ["pending", "requires_action"]) {
      expect(returnViewOf(status, false, true)).toBe("retry");
      expect(returnViewOf(status, false)).toBe("waiting");
    }
    // Once it ended, the end is what is told
    expect(returnViewOf("failed", false, true)).toBe("failed");
    expect(returnViewOf("succeeded", false, true)).toBe("success");
    expect(returnViewOf("unknown", false, true)).toBe("unknown");
  });
});

describe("the waiting", () => {
  it("grows and stops growing", () => {
    expect(pollDelayMs(0)).toBe(1000);
    expect(pollDelayMs(1)).toBeGreaterThan(pollDelayMs(0));
    expect(pollDelayMs(2)).toBeGreaterThan(pollDelayMs(1));
    expect(pollDelayMs(50)).toBe(8000);
  });

  it("stops asking when the payment is settled or no time is left", () => {
    expect(shouldPoll(null, 5000)).toBe(true);
    expect(shouldPoll("pending", 1)).toBe(true);
    expect(shouldPoll("pending", 0)).toBe(false);
    expect(shouldPoll("succeeded", 5000)).toBe(false);
    expect(shouldPoll("failed", 5000)).toBe(false);
    expect(shouldPoll("refunded", 5000)).toBe(false);
    expect(shouldPoll("unknown", 5000)).toBe(true);
  });

  it("counts the time ONCE from the arrival, so a new render or a reload does not start it again", () => {
    const NOW = 1_000_000;
    // First visit: the whole time is left, and the arrival is the moment of now
    expect(waitLeftMs(null, NOW, 60)).toEqual({ arrivedAt: NOW, leftMs: 60_000 });
    // The same visit seen again 20 s later: 40 s left, the arrival is the first one
    expect(waitLeftMs(NOW, NOW + 20_000, 60)).toEqual({ arrivedAt: NOW, leftMs: 40_000 });
    // Past the limit: nothing is left (never negative)
    expect(waitLeftMs(NOW, NOW + 90_000, 60)).toEqual({ arrivedAt: NOW, leftMs: 0 });
    // An arrival from the future, or from an hour ago, is another visit
    expect(waitLeftMs(NOW + 5000, NOW, 60).arrivedAt).toBe(NOW);
    expect(waitLeftMs(NOW, NOW + 3_600_000, 60)).toEqual({
      arrivedAt: NOW + 3_600_000,
      leftMs: 60_000,
    });
  });
});

describe("what the return page shows", () => {
  it("never shows a success without succeeded", () => {
    for (const status of [
      null,
      "pending",
      "processing",
      "requires_action",
      "unknown",
      "paid",
      "ok",
      "refunded",
      "partially_refunded",
    ]) {
      expect(returnViewOf(status, false)).not.toBe("success");
      expect(returnViewOf(status, true)).not.toBe("success");
    }
    expect(returnViewOf("succeeded", false)).toBe("success");
  });

  it("says it keeps confirming only after the limit, and unknown means do not pay again", () => {
    expect(returnViewOf("pending", false)).toBe("waiting");
    expect(returnViewOf("pending", true)).toBe("stillConfirming");
    expect(returnViewOf("unknown", false)).toBe("unknown");
    expect(returnViewOf("refunded", false)).toBe("refunded");
    expect(returnViewOf("partially_refunded", true)).toBe("refunded");
    expect(returnViewOf("failed", false)).toBe("failed");
    expect(returnViewOf("expired", false)).toBe("failed");
  });
});
