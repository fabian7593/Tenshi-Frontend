import { describe, expect, it } from "vitest";
import {
  FAKE_MESSAGE_TYPE,
  frameMessageIsOurs,
  frameOriginOf,
  frameProviderPaymentOf,
  returnPathOf,
} from "./frame-rules";

const URL_OK = "http://localhost:4020/payments/fake/checkout/embedded?payment=fake_pay_123";
const message = (over: Partial<{ origin: string; data: unknown }> = {}) => ({
  origin: "http://localhost:4020",
  data: { type: FAKE_MESSAGE_TYPE, payment: "fake_pay_123", status: "succeeded" },
  ...over,
});

describe("the page of the test provider inside the checkout", () => {
  it("takes the origin and the payment of the frame address", () => {
    expect(frameOriginOf(URL_OK)).toBe("http://localhost:4020");
    expect(frameProviderPaymentOf(URL_OK)).toBe("fake_pay_123");
    expect(frameOriginOf("javascript:alert(1)")).toBeNull();
    expect(frameOriginOf(null)).toBeNull();
    expect(frameProviderPaymentOf("http://x.test/?payment=<script>")).toBeNull();
  });

  it("acts only on a message of the frame about this payment", () => {
    expect(frameMessageIsOurs(message(), URL_OK)).toBe(true);
    expect(frameMessageIsOurs(message({ origin: "https://evil.example" }), URL_OK)).toBe(false);
    expect(
      frameMessageIsOurs(message({ data: { type: "other", payment: "fake_pay_123" } }), URL_OK),
    ).toBe(false);
    expect(
      frameMessageIsOurs(
        message({ data: { type: FAKE_MESSAGE_TYPE, payment: "fake_pay_999" } }),
        URL_OK,
      ),
    ).toBe(false);
    expect(frameMessageIsOurs(message({ data: "text" }), URL_OK)).toBe(false);
    expect(frameMessageIsOurs(message({ data: null }), URL_OK)).toBe(false);
  });

  it("goes back to the page every checkout returns to", () => {
    expect(returnPathOf("PAY-AB 1")).toBe("/billing/return?payment=PAY-AB%201");
  });
});
