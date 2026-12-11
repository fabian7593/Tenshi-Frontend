// @vitest-environment jsdom
import { configure, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { NextIntlClientProvider } from "next-intl";
import type { ComponentProps } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import common from "../../../messages/en.json";
import billing from "../messages/en.json";
import { attemptSlot } from "../attempt-rules";
import type { CheckoutInput } from "../actions/checkout";
import { CheckoutForm } from "./checkout-form";

const mocks = vi.hoisted(() => ({ pay: vi.fn(), push: vi.fn(), cancel: vi.fn() }));
vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: mocks.push, refresh: vi.fn(), replace: vi.fn() }),
  useSearchParams: () => new URLSearchParams("kind=buy"),
}));
vi.mock("../actions/checkout", () => ({ checkoutAction: mocks.pay }));
vi.mock("../actions/payments", () => ({ cancelPaymentAction: mocks.cancel }));
vi.mock("../actions/coupons", () => ({ quoteCouponAction: vi.fn(), redeemCouponAction: vi.fn() }));

const LINKS = {
  terms: { href: "/terms", external: false },
  privacy: { href: "/privacy", external: false },
};
const METHODS = [
  {
    provider: "fake",
    flow: "direct",
    flows: ["direct", "redirect"],
    renewsAutomatically: true,
    publicConfig: null,
  },
  {
    provider: "stripe",
    flow: "redirect",
    flows: ["redirect"],
    renewsAutomatically: true,
    publicConfig: null,
  },
] as const;
const SLOT = attemptSlot({ mark: "-", kind: "buy", planCode: "agency", priceId: 3 });

function form(extra: Partial<ComponentProps<typeof CheckoutForm>> = {}) {
  return (
    <NextIntlClientProvider
      locale="en"
      timeZone="UTC"
      messages={{ ...common, billing: billing.billing, legal: { gate: {} } }}
    >
      <CheckoutForm
        kind="buy"
        planCode="agency"
        priceId={3}
        methods={METHODS}
        payLabel="Pay $49"
        legal={LINKS}
        {...extra}
      />
    </NextIntlClientProvider>
  );
}

const sent = (call: number): CheckoutInput => mocks.pay.mock.calls[call]?.[0] as CheckoutInput;

// A loaded machine (the whole suite, or another job at the same time) can take more than the default second to settle
configure({ asyncUtilTimeout: 5000 });

/**
 * Waits until the first call settled and the button can be pressed again. "checkout-lost" shows up as soon as the attempt
 * is kept (BEFORE the call answers), and a click while the call runs is ignored on purpose.
 */
async function settled() {
  await waitFor(() => {
    expect(screen.getByTestId("checkout-pay")).toBeEnabled();
  });
}

beforeEach(() => {
  vi.clearAllMocks();
  window.sessionStorage.clear();
});

describe("the ways of paying", () => {
  it("says which one renews by itself, only for what renews", () => {
    const first = render(form());
    expect(screen.getAllByText("Renews by itself")).toHaveLength(METHODS.length);
    first.unmount();
    // A pack, or a plan paid once: nothing is charged again with any of them
    render(form({ paidOnce: true }));
    expect(screen.getAllByRole("radio")).toHaveLength(METHODS.length);
    expect(screen.queryByText("Renews by itself")).toBeNull();
  });

  it("writes the day a plan is paid until only when it is the end of what was paid", async () => {
    const user = userEvent.setup();
    const answer = {
      outcome: { kind: "done", payment: null },
      until: "2027-01-01T12:00:00Z",
      seats: null,
    };
    mocks.pay.mockResolvedValueOnce(answer);
    const first = render(form());
    await user.click(screen.getByTestId("checkout-pay"));
    expect(await screen.findByTestId("checkout-success")).toHaveTextContent("January 1, 2027");
    first.unmount();
    // A plan paid once: the backend counts months inside, and the end of the first one is the end of nothing
    mocks.pay.mockResolvedValueOnce(answer);
    render(form({ paidOnce: true }));
    await user.click(screen.getByTestId("checkout-pay"));
    const done = await screen.findByTestId("checkout-success");
    expect(done).toHaveTextContent("Your plan is active.");
    expect(done).not.toHaveTextContent("2027");
  });
});

describe("a checkout with nothing to pay today", () => {
  it("asks no way of paying, says why, and sends none", async () => {
    const user = userEvent.setup();
    mocks.pay.mockResolvedValueOnce({ outcome: { kind: "done", payment: null } });
    render(form({ free: true, methods: [], payLabel: "Activate my plan" }));
    expect(screen.queryByRole("radio")).toBeNull();
    expect(screen.getByTestId("checkout-free")).toHaveTextContent("nothing to pay today");
    await user.click(screen.getByRole("button", { name: "Activate my plan" }));
    expect(await screen.findByTestId("checkout-success")).toHaveTextContent("Your plan is active");
    expect(screen.getByTestId("checkout-success")).not.toHaveTextContent("Payment confirmed");
    expect(sent(0)).toMatchObject({ provider: null, flow: null, token: null });
  });

  it("repeats a lost free attempt exactly: same key, and still no way of paying", async () => {
    const user = userEvent.setup();
    mocks.pay.mockRejectedValueOnce(new Error("network"));
    const first = render(form({ free: true, methods: [] }));
    await user.click(screen.getByTestId("checkout-pay"));
    await screen.findByTestId("checkout-lost");
    await settled();
    first.unmount();
    mocks.pay.mockResolvedValueOnce({ lost: true });
    // Meanwhile the price is not free any more: the lost attempt is asked about as it was
    render(form());
    await user.click(await screen.findByTestId("checkout-pay"));
    await waitFor(() => {
      expect(mocks.pay).toHaveBeenCalledTimes(2);
    });
    expect(sent(1)).toEqual(sent(0));
  });

  it("says nothing was charged when it was not free after all", async () => {
    const user = userEvent.setup();
    mocks.pay.mockResolvedValueOnce({ nothingCharged: true });
    render(form({ free: true, methods: [] }));
    await user.click(screen.getByTestId("checkout-pay"));
    expect(await screen.findByTestId("checkout-nothing-charged")).toHaveTextContent(
      "Nothing was charged",
    );
  });

  it("has no button to pay for what they already have", () => {
    render(form({ owned: true }));
    expect(screen.getByTestId("checkout-owned")).toHaveTextContent("You already have this plan");
    expect(screen.queryByTestId("checkout-pay")).toBeNull();
  });

  it("sends the coupon the page was quoted with", async () => {
    const user = userEvent.setup();
    mocks.pay.mockResolvedValueOnce({ lost: true });
    const coupon = { priceId: 3, applied: { code: "SAVE20", quote: null }, problem: null };
    render(form({ coupon }));
    expect(screen.getByTestId("coupon-applied")).toHaveTextContent("Coupon SAVE20");
    await user.click(screen.getByTestId("checkout-pay"));
    await screen.findByTestId("checkout-lost");
    expect(sent(0).coupon).toBe("SAVE20");
  });
});

describe("paying another way while a payment waits", () => {
  const waiting = {
    // The form of a provider this page cannot open: its panel offers to pay another way
    outcome: {
      kind: "embedded",
      payment: { id: 7, reference: "PAY-ABCD1234" },
      provider: "fake",
      clientSecret: null,
      publishableKey: null,
      iframeUrl: null,
      sdkToken: "x",
    },
  };

  it("goes back to the form only when the payment was really canceled", async () => {
    const user = userEvent.setup();
    mocks.pay.mockResolvedValue(waiting);
    mocks.cancel.mockResolvedValueOnce({ end: "canceled" });
    render(form());
    await user.click(screen.getByTestId("checkout-pay"));
    await user.click(await screen.findByRole("button", { name: "Pay another way" }));
    expect(await screen.findByTestId("checkout-pay")).toBeEnabled();
    expect(mocks.push).not.toHaveBeenCalled();
  });

  it.each(["charged", "unknown"])(
    "follows the payment instead of asking for another one when it ended as %s",
    async (end) => {
      const user = userEvent.setup();
      mocks.pay.mockResolvedValue(waiting);
      mocks.cancel.mockResolvedValueOnce({ end });
      render(form());
      await user.click(screen.getByTestId("checkout-pay"));
      await user.click(await screen.findByRole("button", { name: "Pay another way" }));
      await waitFor(() => {
        expect(mocks.push).toHaveBeenCalledWith("/billing/return?payment=PAY-ABCD1234");
      });
    },
  );
});

describe("the key of an attempt in the checkout form", () => {
  it("keeps the key and the data when the call is rejected, locks the pickers, and repeats it exactly", async () => {
    const user = userEvent.setup();
    mocks.pay.mockRejectedValueOnce(new Error("network"));
    mocks.pay.mockResolvedValueOnce({ lost: true });
    render(form());

    await user.click(screen.getByTestId("checkout-pay"));
    // No full-screen error: the page says there was no answer, and the attempt is kept in the tab
    expect(await screen.findByTestId("checkout-lost")).toBeInTheDocument();
    await settled();
    expect(window.sessionStorage.getItem(SLOT)).toContain(sent(0).key);
    for (const radio of screen.getAllByRole("radio")) expect(radio).toBeDisabled();
    expect(screen.getByTestId("checkout-pay")).toHaveTextContent("Try again");

    await user.click(screen.getByTestId("checkout-pay"));
    await waitFor(() => {
      expect(mocks.pay).toHaveBeenCalledTimes(2);
    });
    // The same key with exactly the same data
    expect(sent(1)).toEqual(sent(0));
  });

  it("finds the attempt again after a reload: same key, same data, pickers locked, and says it may have been paid", async () => {
    const user = userEvent.setup();
    mocks.pay.mockRejectedValueOnce(new Error("network"));
    const first = render(form());
    await user.click(screen.getByTestId("checkout-pay"));
    await screen.findByTestId("checkout-lost");
    await settled();
    first.unmount();

    mocks.pay.mockResolvedValueOnce({ lost: true });
    render(form());
    expect(await screen.findByTestId("checkout-lost")).toHaveTextContent("may have gone through");
    for (const radio of screen.getAllByRole("radio")) expect(radio).toBeDisabled();
    await user.click(screen.getByTestId("checkout-pay"));
    await waitFor(() => {
      expect(mocks.pay).toHaveBeenCalledTimes(2);
    });
    expect(sent(1)).toEqual(sent(0));
  });

  it("forgets the attempt after a clear answer, and the next one has a NEW key", async () => {
    const user = userEvent.setup();
    mocks.pay.mockResolvedValueOnce({
      outcome: { kind: "failed", reason: "card_declined", payment: null },
    });
    mocks.pay.mockResolvedValueOnce({
      outcome: { kind: "failed", reason: "card_declined", payment: null },
    });
    render(form());

    await user.click(screen.getByTestId("checkout-pay"));
    await screen.findByTestId("checkout-failed");
    await settled();
    expect(window.sessionStorage.getItem(SLOT)).toBeNull();
    await waitFor(() => {
      for (const radio of screen.getAllByRole("radio")) expect(radio).toBeEnabled();
    });

    await user.click(screen.getByTestId("checkout-pay"));
    await waitFor(() => {
      expect(mocks.pay).toHaveBeenCalledTimes(2);
    });
    expect(sent(1).key).not.toBe(sent(0).key);
  });

  it("ignores something the tab holds that is not an attempt", () => {
    window.sessionStorage.setItem(SLOT, '{"key":"x","data":1}');
    render(form());
    expect(screen.queryByTestId("checkout-lost")).not.toBeInTheDocument();
    for (const radio of screen.getAllByRole("radio")) expect(radio).toBeEnabled();
  });
});
