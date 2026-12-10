// @vitest-environment jsdom
import { configure, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { NextIntlClientProvider } from "next-intl";
import { beforeEach, describe, expect, it, vi } from "vitest";
import common from "../../../messages/en.json";
import billing from "../messages/en.json";
import { attemptSlot } from "../attempt-rules";
import type { CheckoutInput } from "../actions/checkout";
import { CheckoutForm } from "./checkout-form";

const mocks = vi.hoisted(() => ({ pay: vi.fn(), push: vi.fn() }));
vi.mock("next/navigation", () => ({ useRouter: () => ({ push: mocks.push, refresh: vi.fn() }) }));
vi.mock("../actions/checkout", () => ({ checkoutAction: mocks.pay }));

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
const SLOT = attemptSlot({ kind: "buy", planCode: "agency", priceId: 3 });

function form() {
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
