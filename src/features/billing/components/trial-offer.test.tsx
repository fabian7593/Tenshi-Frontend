// @vitest-environment jsdom
import { screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { renderIntl } from "../../../../test/render";
import type { PlanView } from "../plan-rules";
import type { MySubscription, SubscriptionView } from "../subscription-rules";
import { PlanChooser } from "./plan-chooser";
import { PricingGrid } from "./pricing-grid";

/** Free days are written only for whoever can have them: the card and its button say the same. */

vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh: () => undefined }) }));
vi.mock("../actions/subscription", () => ({
  consumePlanIntentAction: () => Promise.resolve(),
  startTrialAction: vi.fn(),
}));

const pro: PlanView = {
  id: 2,
  code: "pro",
  name: "Pro",
  description: null,
  isDefault: false,
  isPublic: true,
  status: "active",
  prices: [
    {
      id: 1,
      type: "recurring",
      amount: 1900,
      perSeat: false,
      currency: "USD",
      interval: "month",
      intervalCount: 1,
      periodCount: null,
      trialDays: 14,
      status: "active",
    },
  ],
  features: [],
  limits: [],
  credits: [],
  activeSubscribers: 0,
  trialSubscribers: 0,
  translations: {},
};
const paid = (status: SubscriptionView["status"]): SubscriptionView => ({
  id: 7,
  status,
  planCode: "starter",
  quantity: null,
  currentPeriodStart: "2026-12-01T12:00:00Z",
  currentPeriodEnd: "2027-01-01T12:00:00Z",
  cancelAtPeriodEnd: false,
  trialEndsAt: null,
  pastDueSince: null,
  nextRetryAt: null,
  graceEndsAt: null,
  hasSavedPaymentMethod: false,
  renewsAutomatically: true,
  renewalNoticeAt: null,
  complimentary: false,
  endsAt: null,
  scheduledChange: null,
  paymentMethod: null,
  price: null,
  nextCharge: null,
});

const choose = (
  mine: Pick<MySubscription, "trialAvailable" | "subscription">,
  { payable = true, trialMode = "end" }: { payable?: boolean; trialMode?: "start" | "end" } = {},
) => {
  renderIntl(
    <PlanChooser
      plans={[pro]}
      trialMode={trialMode}
      now="2026-12-09T12:00:00Z"
      mine={{ plan: null, ownerCredit: [], covered: false, seats: null, ...mine }}
      canManage
      intent={null}
      payable={payable}
    />,
  );
  return screen.getByTestId("choose-card").textContent;
};

describe("the free days of a card", () => {
  it("are offered to who never had them", () => {
    expect(choose({ trialAvailable: true, subscription: null })).toContain("14 days free");
  });

  it("are not promised to who used them, nor to who already has a subscription", () => {
    expect(choose({ trialAvailable: false, subscription: null })).not.toContain("14 days free");
    document.body.replaceChildren();
    expect(choose({ trialAvailable: true, subscription: paid("active") })).not.toContain(
      "14 days free",
    );
  });

  it("are not in the public prices either when the customer cannot have them", () => {
    const grid = (offersTrial: boolean) =>
      renderIntl(
        <PricingGrid
          plans={[pro]}
          trialMode="end"
          now="2026-12-09T12:00:00Z"
          payable
          offersTrial={offersTrial}
          destination="plans"
        />,
      );
    const { unmount } = grid(true);
    expect(screen.getByTestId("price-trial")).toHaveTextContent("14 days free");
    unmount();
    grid(false);
    expect(screen.getByTestId("price-trial")).toBeEmptyDOMElement();
    expect(screen.getByRole("link", { name: "Choose Pro" })).toBeVisible();
  });
});

describe("a plan with a price while the app has no way to charge", () => {
  const free: PlanView = { ...pro, id: 1, code: "free", name: "Free", isDefault: true, prices: [] };
  const grid = (trialMode: "start" | "end", offersTrial: boolean) =>
    renderIntl(
      <PricingGrid
        plans={[free, pro]}
        trialMode={trialMode}
        now="2026-12-09T12:00:00Z"
        payable={false}
        offersTrial={offersTrial}
        destination="register"
      />,
    );

  it("says it is not on sale yet in the public prices, and the free one still opens the sign-up", () => {
    grid("start", true);
    expect(screen.getByRole("button", { name: "Not on sale yet" })).toBeDisabled();
    expect(screen.queryByRole("link", { name: /Pro/ })).toBeNull();
    expect(screen.queryByText(/14 days/)).toBeNull();
    expect(screen.getByRole("link", { name: "Start free" })).toHaveAttribute(
      "href",
      "/register?plan=free",
    );
  });

  it("keeps the free days that ask for no card", () => {
    grid("end", true);
    expect(screen.getByRole("link", { name: "Start free trial" })).toBeVisible();
    expect(screen.queryByTestId("not-on-sale")).toBeNull();
  });

  it("says the same to a customer who chooses a plan", () => {
    expect(
      choose({ trialAvailable: true, subscription: null }, { payable: false, trialMode: "start" }),
    ).toContain("Not on sale yet");
    expect(screen.queryByText(/14 days/)).toBeNull();
    document.body.replaceChildren();
    expect(choose({ trialAvailable: false, subscription: null }, { payable: false })).toContain(
      "Not on sale yet",
    );
  });
});
