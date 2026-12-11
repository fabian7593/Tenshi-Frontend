// @vitest-environment jsdom
import { screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { renderIntl } from "../../../../test/render";
import type { RedeemedCoupon } from "../dal/coupons";
import { CouponsCard } from "./coupons-card";

vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh: () => undefined }) }));
vi.mock("../actions/coupons", () => ({ redeemCouponAction: vi.fn() }));

const coupon = (limitedToPlans: readonly string[] | null): RedeemedCoupon => ({
  id: 1,
  code: "SAVE",
  name: "Save",
  discountType: "percent",
  percentOff: 20,
  amountOff: null,
  currency: null,
  duration: "once",
  usesLeft: 1,
  status: "active",
  limitedToPlans,
});
const NAMES = { pro: "Pro", team: "Team" };
const show = (limitedToPlans: readonly string[] | null) =>
  renderIntl(<CouponsCard coupons={[coupon(limitedToPlans)]} planNames={NAMES} />);

describe("what a redeemed coupon is for", () => {
  it("names the plans it is for, so nobody waits for it in a pack of credits", () => {
    show(["pro", "team"]);
    expect(screen.getByTestId("coupon-limits")).toHaveTextContent("Only for Pro and Team.");
  });

  it("names only the plans that are on sale, and says it plainly when none is", () => {
    show(["pro", "old"]);
    expect(screen.getByTestId("coupon-limits")).toHaveTextContent("Only for Pro.");
  });

  it("says nothing about one that is good for everything", () => {
    show(null);
    expect(screen.queryByTestId("coupon-limits")).toBeNull();
  });

  it("does not leave a limit out when the plans have no name here", () => {
    show(["old"]);
    expect(screen.getByTestId("coupon-limits")).toHaveTextContent("Only for some plans.");
  });
});
