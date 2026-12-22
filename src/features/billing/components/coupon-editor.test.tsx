// @vitest-environment jsdom
import { fireEvent, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { renderIntl } from "../../../../test/render";

vi.mock("next/navigation", () => ({ useRouter: () => ({ push: vi.fn(), refresh: vi.fn() }) }));
vi.mock("../actions/coupons-admin", () => ({ saveCouponAction: vi.fn() }));

import { CouponEditor } from "./coupon-editor";

describe("CouponEditor", () => {
  it("says in words that a new coupon cannot end on a day that already passed", () => {
    renderIntl(
      <CouponEditor coupon={null} plans={[]} currency="USD" permissions={["coupon.create"]} />,
    );
    fireEvent.change(screen.getByLabelText("Last day"), { target: { value: "2020-01-01" } });
    fireEvent.click(screen.getByTestId("coupon-save"));
    expect(
      screen.getByText("Choose today or a later day: a coupon that already ended cannot be used."),
    ).toBeInTheDocument();
  });
});
