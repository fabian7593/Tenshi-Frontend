// @vitest-environment jsdom
import { screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { renderIntl } from "../../../../test/render";
import type { ChangeQuote } from "../change-rules";
import type { OrderView } from "../checkout-rules";

const quoteChange = vi.hoisted(() => vi.fn());
vi.mock("next/navigation", () => ({ useRouter: () => ({ push: vi.fn(), refresh: vi.fn() }) }));
vi.mock("../actions/subscription", () => ({
  quoteChangeAction: quoteChange,
  changePlanAction: vi.fn(),
}));

import { ChangeDialog } from "./change-dialog";
import { CheckoutOrder } from "./checkout-order";

const QUOTE: ChangeQuote = {
  kind: "upgrade",
  applies: "now",
  inTrial: false,
  fromPriceId: 5,
  toPriceId: 8,
  toPlanCode: "pro",
  currency: "USD",
  currentAmount: 1900,
  newAmount: 4900,
  credit: 1267,
  chargeNow: 3633,
  leftoverCredit: 0,
  fromQuantity: null,
  toQuantity: null,
  addedSeatsUntil: null,
  effectiveAt: "2026-12-09T12:00:00Z",
  newPeriodStart: "2026-12-09T12:00:00Z",
  newPeriodEnd: "2027-01-09T12:00:00Z",
  over: [],
};

/** A credit lowers what is paid: it is written the same way wherever it shows. */
describe("the sign of a credit", () => {
  it("is in the order of a change of plan", () => {
    const order: OrderView = {
      kind: "change",
      planName: "Pro",
      interval: "month",
      intervalCount: 1,
      currency: "USD",
      amount: 4900,
      dueNow: 3633,
      quote: QUOTE,
    };
    renderIntl(<CheckoutOrder order={order} />);
    expect(screen.getByTestId("checkout-order")).toHaveTextContent("− $12.67");
  });

  it("is in the order of a purchase: the coupon with its code and the balance, each with its line", () => {
    const order: OrderView = {
      kind: "buy",
      planName: "Pro",
      interval: "month",
      intervalCount: 1,
      currency: "USD",
      amount: 4900,
      dueNow: 3400,
      taken: { discount: 1000, coupon: "SAVE10", credit: 500 },
      period: { start: "2026-12-09T12:00:00Z", end: "2027-01-09T12:00:00Z" },
      quote: null,
    };
    renderIntl(<CheckoutOrder order={order} />);
    const card = screen.getByTestId("checkout-order");
    expect(card).toHaveTextContent("Price$49");
    expect(card).toHaveTextContent("Coupon SAVE10− $10");
    expect(card).toHaveTextContent("Your balance− $5");
    expect(screen.getByTestId("checkout-total")).toHaveTextContent("Total today$34");
  });

  it("is in the dialog of a change of plan", async () => {
    quoteChange.mockResolvedValue({ quote: QUOTE });
    renderIntl(<ChangeDialog priceId={8} planName="Pro" payable onClose={vi.fn()} />);
    expect(await screen.findByText("− $12.67")).toBeVisible();
  });
});
