// @vitest-environment jsdom
import { screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { renderIntl } from "../../../../test/render";
import type { PaymentDetailView } from "../payment-list-rules";
import { PaymentDetail } from "./payment-detail";

const mocks = vi.hoisted(() => ({ cancel: vi.fn(), refresh: vi.fn() }));
vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh: mocks.refresh }) }));
vi.mock("../actions/payments", () => ({ cancelPaymentAction: mocks.cancel }));

const payment = (patch: Partial<PaymentDetailView> = {}): PaymentDetailView =>
  ({
    id: 7,
    reference: "PAY-ABCD1234",
    status: "pending",
    purpose: "subscription",
    provider: "stripe",
    flow: "redirect",
    amount: 4900,
    amountRefunded: 0,
    currency: "USD",
    failureReason: null,
    createdAt: "2026-12-10T12:00:00Z",
    succeededAt: null,
    nextAction: { type: "redirect", url: "https://pay.example.com/x", manual: null },
    proofs: [],
    ...patch,
  }) as PaymentDetailView;

const show = (patch: Partial<PaymentDetailView> = {}) =>
  renderIntl(<PaymentDetail payment={payment(patch)} canManage reviewHours={24} />);

beforeEach(() => {
  vi.resetAllMocks();
});

describe("a try the provider refused", () => {
  it("is not an end while the payment waits: it says so and the page of the provider is still there", () => {
    show({ failureReason: "card_declined" });
    expect(screen.getByTestId("payment-last-try")).toHaveTextContent(
      "this payment is still open: you can try again. The card was declined.",
    );
    expect(screen.queryByTestId("payment-failure")).toBeNull();
    expect(screen.getByTestId("payment-continue")).toBeVisible();
  });

  it("is the end once the payment failed", () => {
    show({ status: "failed", failureReason: "card_declined" });
    expect(screen.getByTestId("payment-failure")).toBeVisible();
    expect(screen.queryByTestId("payment-last-try")).toBeNull();
    expect(screen.queryByTestId("payment-continue")).toBeNull();
  });
});

describe("canceling a payment that waits", () => {
  it.each([
    ["charged", "it was already charged. Do not pay again."],
    ["unknown", "we are still checking with your bank whether it was charged. Do not pay again."],
  ])("says what it found when it ended as %s", async (end, words) => {
    mocks.cancel.mockResolvedValue({ end });
    const { user } = show({ failureReason: "card_declined" });
    await user.click(screen.getByTestId("payment-cancel"));
    expect(await screen.findByTestId("payment-too-late")).toHaveTextContent(words);
    expect(mocks.refresh).toHaveBeenCalled();
    // Nothing beside it says the opposite: no try to repeat and no way to pay again
    expect(screen.queryByTestId("payment-last-try")).toBeNull();
    expect(screen.queryByTestId("payment-continue")).toBeNull();
    expect(screen.queryByTestId("payment-cancel")).toBeNull();
  });

  it("only reads it again when it was canceled", async () => {
    mocks.cancel.mockResolvedValueOnce({ end: "canceled" });
    const { user } = show();
    await user.click(screen.getByTestId("payment-cancel"));
    await waitFor(() => {
      expect(mocks.refresh).toHaveBeenCalledTimes(1);
    });
    expect(screen.queryByTestId("payment-too-late")).toBeNull();
  });

  it("says it could not when there was no answer", async () => {
    mocks.cancel.mockResolvedValueOnce({ view: { kind: "unavailable" } });
    const { user } = show();
    await user.click(screen.getByTestId("payment-cancel"));
    expect(await screen.findByRole("alert")).toHaveTextContent("could not be canceled");
  });
});
