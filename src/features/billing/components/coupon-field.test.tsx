// @vitest-environment jsdom
import { screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { renderIntl } from "../../../../test/render";
import { CouponField } from "./coupon-field";

const mocks = vi.hoisted(() => ({
  quote: vi.fn(),
  redeem: vi.fn(),
  replace: vi.fn(),
  refresh: vi.fn(),
}));
vi.mock("next/navigation", () => ({
  useRouter: () => ({ replace: mocks.replace, refresh: mocks.refresh }),
  useSearchParams: () => new URLSearchParams("kind=buy&plan=pro&price=2"),
}));
vi.mock("../actions/coupons", () => ({
  quoteCouponAction: mocks.quote,
  redeemCouponAction: mocks.redeem,
}));

beforeEach(() => {
  vi.resetAllMocks();
});

const typeAndApply = async (user: ReturnType<typeof renderIntl>["user"], code: string) => {
  await user.click(screen.getByTestId("coupon-open"));
  await user.type(screen.getByTestId("coupon-input"), code);
  await user.click(screen.getByTestId("coupon-apply"));
};

describe("the coupon of a purchase", () => {
  it("a good one goes to the address, so the server quotes the whole order again", async () => {
    mocks.quote.mockResolvedValue({ code: "SAVE20" });
    const { user } = renderIntl(<CouponField priceId={2} applied={null} disabled={false} />);
    await typeAndApply(user, "save20");
    await waitFor(() => {
      expect(mocks.replace).toHaveBeenCalledWith("?kind=buy&plan=pro&price=2&coupon=SAVE20", {
        scroll: false,
      });
    });
    // It is redeemed by the payment, not before
    expect(mocks.redeem).not.toHaveBeenCalled();
  });

  it("a bad one says why and leaves the order as it was", async () => {
    mocks.quote.mockResolvedValue({ problem: "not_found" });
    const { user } = renderIntl(<CouponField priceId={2} applied={null} disabled={false} />);
    await typeAndApply(user, "NOPE");
    expect(await screen.findByText(/That coupon does not exist/)).toBeVisible();
    expect(mocks.replace).not.toHaveBeenCalled();
  });

  it("can be taken off", async () => {
    const applied = { code: "SAVE20", quote: null };
    const { user } = renderIntl(<CouponField priceId={2} applied={applied} disabled={false} />);
    await user.click(screen.getByTestId("coupon-remove"));
    await waitFor(() => {
      expect(mocks.replace).toHaveBeenCalledWith("?kind=buy&plan=pro&price=2", { scroll: false });
    });
  });

  it("opens with the problem of the coupon the address brought", () => {
    renderIntl(<CouponField priceId={2} applied={null} found="limit_reached" disabled={false} />);
    expect(screen.getByText("That coupon has no uses left.")).toBeVisible();
  });
});

describe("the coupon of the next period", () => {
  it("is redeemed when it is applied, and the field says it stays in the account", async () => {
    mocks.quote.mockResolvedValue({ code: "SAVE20" });
    mocks.redeem.mockResolvedValue({ ok: true });
    const { user } = renderIntl(
      <CouponField priceId={2} applied={null} redeems disabled={false} />,
    );
    await user.click(screen.getByTestId("coupon-open"));
    expect(screen.getByText(/It stays in your account/)).toBeVisible();
    await user.type(screen.getByTestId("coupon-input"), "SAVE20");
    await user.click(screen.getByTestId("coupon-apply"));
    await waitFor(() => {
      expect(mocks.redeem).toHaveBeenCalledWith("SAVE20", expect.any(String));
    });
    expect(mocks.replace).not.toHaveBeenCalled();
  });

  it("is not redeemed when it is not good for this price", async () => {
    mocks.quote.mockResolvedValue({ problem: "not_applicable" });
    const { user } = renderIntl(
      <CouponField priceId={2} applied={null} redeems disabled={false} />,
    );
    await typeAndApply(user, "OTHER");
    expect(await screen.findByText("That coupon is not valid for this plan.")).toBeVisible();
    expect(mocks.redeem).not.toHaveBeenCalled();
  });
});
