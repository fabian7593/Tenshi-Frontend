// @vitest-environment jsdom
import { configure, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { NextIntlClientProvider } from "next-intl";
import { beforeEach, describe, expect, it, vi } from "vitest";
import common from "../../../messages/en.json";
import billing from "../messages/en.json";
import type { CheckoutOutcome, PaymentView } from "../payment-rules";
import { StripeAuthenticatePanel, StripeElementPanel, TestFramePanel } from "./provider-panels";

// The router of Next is one stable object: the double must be too, or the effects of the panels would run again
const mocks = vi.hoisted(() => {
  const push = vi.fn();
  return { push, router: { push, refresh: vi.fn() } };
});
vi.mock("next/navigation", () => ({ useRouter: () => mocks.router }));
configure({ asyncUtilTimeout: 5000 });

const payment: PaymentView = {
  id: 4,
  reference: "PAY-ABCD1234",
  status: "requires_action",
  amount: 4900,
  currency: "USD",
  provider: "stripe",
  purpose: "subscription",
  failureReason: null,
  succeededAt: null,
};
type Embedded = Extract<CheckoutOutcome, { kind: "embedded" }>;
type Authenticate = Extract<CheckoutOutcome, { kind: "authenticate" }>;
const embedded = (over: Partial<Embedded> = {}): Embedded => ({
  kind: "embedded",
  payment,
  provider: "stripe",
  clientSecret: "pi_1_secret_2",
  publishableKey: "pk_test_x",
  iframeUrl: null,
  sdkToken: null,
  ...over,
});
const authenticate = (over: Partial<Authenticate> = {}): Authenticate => ({
  kind: "authenticate",
  payment,
  provider: "stripe",
  clientSecret: "pi_1_secret_2",
  publishableKey: "pk_test_x",
  url: null,
  ...over,
});

function wrap(node: React.ReactNode) {
  return (
    <NextIntlClientProvider
      locale="en"
      timeZone="UTC"
      messages={{ ...common, billing: billing.billing, legal: { gate: {} } }}
    >
      {node}
    </NextIntlClientProvider>
  );
}

/** A double of Stripe.js: the card is typed in its frame, so the test only sees what the web asks of it. */
function sdk(over: Record<string, unknown> = {}) {
  const element = { mount: vi.fn(), destroy: vi.fn() };
  const elements = { create: vi.fn(() => element) };
  const stripe = {
    elements: vi.fn(() => elements),
    confirmPayment: vi.fn(() => Promise.resolve({})),
    handleNextAction: vi.fn(() => Promise.resolve({ paymentIntent: { status: "succeeded" } })),
    ...over,
  };
  return { stripe, element, load: vi.fn(() => Promise.resolve(stripe as never)) };
}

beforeEach(() => {
  vi.clearAllMocks();
});

describe("the card inside the element of the provider", () => {
  it("mounts the element with the secret and goes to the return page, never saying paid by itself", async () => {
    const double = sdk();
    const user = userEvent.setup();
    render(wrap(<StripeElementPanel outcome={embedded()} onOther={vi.fn()} load={double.load} />));
    await waitFor(() => {
      expect(screen.getByRole("button", { name: "Pay now" })).toBeEnabled();
    });
    expect(double.load).toHaveBeenCalledWith("pk_test_x");
    expect(double.element.mount).toHaveBeenCalled();
    expect(screen.queryByText(/confirmed/i)).toBeNull();
    await user.click(screen.getByRole("button", { name: "Pay now" }));
    await waitFor(() => {
      expect(mocks.push).toHaveBeenCalledWith("/billing/return?payment=PAY-ABCD1234");
    });
    const params = (double.stripe.confirmPayment.mock.calls as unknown as [unknown][])[0]?.[0] as {
      confirmParams: { return_url: string };
      redirect: string;
    };
    expect(params.redirect).toBe("if_required");
    expect(params.confirmParams.return_url).toContain("/billing/return?payment=PAY-ABCD1234");
  });

  it("says the payment did not go through, and stays, when Stripe answers an error", async () => {
    const double = sdk({
      confirmPayment: vi.fn(() => Promise.resolve({ error: { type: "card_error" } })),
    });
    const user = userEvent.setup();
    render(wrap(<StripeElementPanel outcome={embedded()} onOther={vi.fn()} load={double.load} />));
    await waitFor(() => {
      expect(screen.getByRole("button", { name: "Pay now" })).toBeEnabled();
    });
    await user.click(screen.getByRole("button", { name: "Pay now" }));
    expect(await screen.findByText(/did not go through/i)).toBeTruthy();
    expect(mocks.push).not.toHaveBeenCalled();
  });

  it("offers another way when there is no key, no secret or no SDK", async () => {
    const other = vi.fn();
    const user = userEvent.setup();
    render(
      wrap(
        <StripeElementPanel
          outcome={embedded({ publishableKey: null })}
          onOther={other}
          load={sdk().load}
        />,
      ),
    );
    await user.click(await screen.findByRole("button", { name: "Pay another way" }));
    expect(other).toHaveBeenCalled();
    render(
      wrap(
        <StripeElementPanel
          outcome={embedded()}
          onOther={other}
          load={() => Promise.resolve(null)}
        />,
      ),
    );
    expect((await screen.findAllByTestId("panel-unavailable")).length).toBeGreaterThan(0);
  });
});

describe("3-D Secure with the SDK", () => {
  it("hands the secret to the SDK and then goes to the return page", async () => {
    const double = sdk();
    render(
      wrap(
        <StripeAuthenticatePanel outcome={authenticate()} onOther={vi.fn()} load={double.load} />,
      ),
    );
    await waitFor(() => {
      expect(mocks.push).toHaveBeenCalledWith("/billing/return?payment=PAY-ABCD1234");
    });
    expect(double.stripe.handleNextAction).toHaveBeenCalledWith({ clientSecret: "pi_1_secret_2" });
  });

  it("lets the person try again after the bank could not confirm", async () => {
    const handle = vi
      .fn()
      .mockResolvedValueOnce({ error: { type: "card_error" } })
      .mockResolvedValueOnce({ paymentIntent: { status: "succeeded" } });
    const double = sdk({ handleNextAction: handle });
    const user = userEvent.setup();
    render(
      wrap(
        <StripeAuthenticatePanel outcome={authenticate()} onOther={vi.fn()} load={double.load} />,
      ),
    );
    await user.click(await screen.findByRole("button", { name: "Try again" }));
    await waitFor(() => {
      expect(mocks.push).toHaveBeenCalled();
    });
    expect(handle).toHaveBeenCalledTimes(2);
  });
});

describe("the page of the test provider", () => {
  const url = "http://localhost:4020/payments/fake/checkout/embedded?payment=fake_pay_1";
  const post = (origin: string, data: unknown) => {
    window.dispatchEvent(new MessageEvent("message", { origin, data }));
  };

  it("draws the frame sandboxed and follows only a message of its origin about this payment", async () => {
    render(
      wrap(
        <TestFramePanel
          outcome={embedded({ clientSecret: null, iframeUrl: url })}
          onOther={vi.fn()}
        />,
      ),
    );
    const frame = screen.getByTestId("test-frame");
    expect(frame.getAttribute("sandbox")).toContain("allow-scripts");
    expect(frame.getAttribute("sandbox")).not.toContain("allow-top-navigation");
    post("https://evil.example", { type: "tenshi:fake-payment", payment: "fake_pay_1" });
    post("http://localhost:4020", { type: "tenshi:fake-payment", payment: "other" });
    post("http://localhost:4020", "hello");
    expect(mocks.push).not.toHaveBeenCalled();
    post("http://localhost:4020", {
      type: "tenshi:fake-payment",
      payment: "fake_pay_1",
      status: "succeeded",
    });
    await waitFor(() => {
      expect(mocks.push).toHaveBeenCalledWith("/billing/return?payment=PAY-ABCD1234");
    });
  });

  it("does not draw a frame for an address it may not follow", () => {
    render(
      wrap(
        <TestFramePanel
          outcome={embedded({ clientSecret: null, iframeUrl: "javascript:alert(1)" })}
          onOther={vi.fn()}
        />,
      ),
    );
    expect(screen.queryByTestId("test-frame")).toBeNull();
    expect(screen.getByTestId("panel-unavailable")).toBeTruthy();
  });
});
