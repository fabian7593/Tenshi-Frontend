import { describe, expect, it } from "vitest";
import {
  actionsOf,
  isOpen,
  methodLabel,
  toneOf,
  type PaymentDetailView,
} from "./payment-list-rules";
import { nextActionOf } from "./payment-rules";

const detail = (status: string, next: Parameters<typeof nextActionOf>[0]): PaymentDetailView => ({
  id: 7,
  reference: "PAY-7",
  status,
  amount: 1900,
  currency: "USD",
  provider: "manual",
  purpose: "subscription",
  failureReason: null,
  succeededAt: null,
  flow: "manual",
  amountRefunded: 0,
  createdAt: null,
  planCode: "pro",
  nextAction: nextActionOf(next),
  proofs: [],
});

describe("what the payment list shows", () => {
  it("colors only a paid payment as a success", () => {
    expect(toneOf("succeeded")).toBe("success");
    expect(toneOf("failed")).toBe("danger");
    expect(toneOf("canceled")).toBe("neutral");
    expect(toneOf("refunded")).toBe("accent");
    expect(toneOf("pending")).toBe("warning");
    expect(toneOf("unknown")).toBe("warning");
  });

  it("lets the customer cancel only a payment nobody decided", () => {
    expect(isOpen("pending")).toBe(true);
    expect(isOpen("requires_action")).toBe(true);
    for (const status of ["succeeded", "failed", "canceled", "unknown", "processing"])
      expect(isOpen(status)).toBe(false);
  });

  it("offers the continue link only for a safe redirect, and nothing to a decided payment", () => {
    const redirect = detail("pending", { type: "redirect", url: "https://pay.example.com/x" });
    expect(actionsOf(redirect, true)).toEqual({
      continueUrl: "https://pay.example.com/x",
      manual: false,
      cancel: true,
    });
    const unsafe = detail("pending", { type: "redirect", url: "javascript:alert(1)" });
    expect(actionsOf(unsafe, true).continueUrl).toBeNull();
    expect(actionsOf(detail("succeeded", { type: "none" }), true)).toEqual({
      continueUrl: null,
      manual: false,
      cancel: false,
    });
  });

  it("offers nothing to a person who may not manage the billing", () => {
    const redirect = detail("pending", { type: "redirect", url: "https://pay.example.com/x" });
    expect(actionsOf(redirect, false)).toEqual({ continueUrl: null, manual: false, cancel: false });
  });

  it("shows the instructions of a transfer while it waits", () => {
    const manual = detail("requires_action", {
      type: "manual_instructions",
      method: "bank_transfer",
      reference: "PAY-7",
      amount: 1900,
      currency: "USD",
      amount_display: "$19.00",
      instructions: { bank: "Banco X" },
    });
    expect(manual.nextAction.manual?.fields).toEqual([{ key: "bank", value: "Banco X" }]);
    expect(actionsOf(manual, true).manual).toBe(true);
    // A transfer with no reference to write has nothing to show
    const broken = detail("requires_action", {
      type: "manual_instructions",
      method: "bank_transfer",
    });
    expect(actionsOf(broken, true).manual).toBe(false);
  });

  it("writes the brand of a wallet without a number, never a null", () => {
    expect(methodLabel({ brand: "visa", last4: "4242", wallet: false })).toEqual({
      brand: "visa",
      last4: "4242",
    });
    expect(methodLabel({ brand: "paypal", last4: null, wallet: true })).toEqual({
      brand: "paypal",
      last4: null,
    });
    expect(methodLabel({ brand: "paypal", last4: "1234", wallet: true })?.last4).toBeNull();
    expect(methodLabel(null)).toBeNull();
    expect(methodLabel({ brand: "", last4: null, wallet: false })).toBeNull();
  });
});
