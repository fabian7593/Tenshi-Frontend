// @vitest-environment jsdom
import { screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { renderIntl } from "../../../../test/render";
import type { PaymentView } from "../payment-rules";
import { ReturnStatus } from "./return-status";

const mocks = vi.hoisted(() => ({ confirm: vi.fn() }));
vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh: () => undefined }) }));
vi.mock("../actions/checkout", () => ({
  confirmReturnAction: mocks.confirm,
  paymentStatusAction: () => Promise.resolve({}),
}));

const payment = (status: string) =>
  ({
    id: 7,
    reference: "PAY-ABCD1234",
    status,
    purpose: "subscription",
    failureReason: null,
  }) as PaymentView;
const show = (status: string) => {
  mocks.confirm.mockResolvedValue({ payment: payment(status) });
  renderIntl(
    <ReturnStatus
      payment={payment(status)}
      returned={{}}
      waitSeconds={1}
      balance={<p>You have $5.00 in your favor.</p>}
    />,
  );
};

beforeEach(() => {
  vi.resetAllMocks();
});

describe("the balance on the way back from a payment", () => {
  it("is there when the payment went through: one that came too late to change the plan is kept as balance", async () => {
    show("succeeded");
    expect(await screen.findByText("You have $5.00 in your favor.")).toBeVisible();
  });

  it("is not there when the payment did not go through", () => {
    show("failed");
    expect(screen.queryByText("You have $5.00 in your favor.")).toBeNull();
  });
});
