// @vitest-environment jsdom
import { render, screen, within } from "@testing-library/react";
import { NextIntlClientProvider } from "next-intl";
import type { ReactElement } from "react";
import { describe, expect, it, vi } from "vitest";
import common from "../../../messages/en.json";
import billing from "../messages/en.json";
import type { MySubscription, SubscriptionView } from "../subscription-rules";
import type { UsageMetric } from "../usage-rules";
import { LimitReached } from "./limit-reached";
import { SubscriptionSummary } from "./subscription-summary";
import { UsageBars } from "./usage-bars";

vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh: () => undefined }) }));
vi.mock("../actions/subscription", () => ({
  resumeSubscriptionAction: () => Promise.resolve({ ok: true }),
  undoChangeAction: () => Promise.resolve({ ok: true }),
  cancelSubscriptionAction: () => Promise.resolve({ ok: true }),
}));

const NOW = "2026-12-07T12:00:00Z";

function show(element: ReactElement) {
  return render(
    <NextIntlClientProvider
      locale="en"
      timeZone="UTC"
      messages={{ ...common, billing: billing.billing }}
    >
      {element}
    </NextIntlClientProvider>,
  );
}

const sub = (patch: Partial<SubscriptionView> = {}): SubscriptionView => ({
  id: 1,
  status: "active",
  planCode: "pro",
  quantity: null,
  currentPeriodStart: "2026-11-27T12:00:00Z",
  currentPeriodEnd: "2026-12-27T12:00:00Z",
  cancelAtPeriodEnd: false,
  trialEndsAt: null,
  pastDueSince: null,
  nextRetryAt: null,
  graceEndsAt: null,
  hasSavedPaymentMethod: true,
  renewsAutomatically: true,
  renewalNoticeAt: null,
  complimentary: false,
  endsAt: null,
  scheduledChange: null,
  paymentMethod: { brand: "Visa", last4: "4242" },
  price: null,
  nextCharge: null,
  ...patch,
});
const mine = (subscription: SubscriptionView | null): MySubscription => ({
  plan: {
    code: subscription === null ? "free" : "pro",
    name: subscription === null ? "Free" : "Pro",
    amount: subscription === null ? 0 : 1900,
    currency: "USD",
    interval: subscription === null ? null : "month",
    isDefault: subscription === null,
  },
  subscription,
  trialAvailable: true,
  covered: false,
  seats: null,
});
const summary = (data: MySubscription, canManage = true) =>
  show(
    <SubscriptionSummary
      data={data}
      now={NOW}
      canManage={canManage}
      single={false}
      payable
      cancelReasons={["too_expensive", "other"]}
    />,
  );

describe("SubscriptionSummary, the text of each state", () => {
  it("says how much, until when and that it renews by itself with the card", () => {
    summary(mine(sub()));
    expect(screen.getByText("$19 per month")).toBeInTheDocument();
    expect(screen.getByTestId("subscription-renewal")).toHaveTextContent(
      "Renews by itself on December 27, 2026 with Visa •••• 4242.",
    );
    expect(screen.getByTestId("subscription-state")).toHaveAttribute("data-state", "active");
  });

  it("shows the price the subscription is on (the yearly one), not the first price of the plan", () => {
    summary(
      mine(
        sub({
          price: {
            priceId: 2,
            amount: 19000,
            perSeat: false,
            recurring: true,
            total: 19000,
            currency: "USD",
            interval: "year",
            intervalCount: 1,
          },
        }),
      ),
    );
    expect(screen.getByText("$190 per year")).toBeInTheDocument();
    expect(screen.queryByText("$19 per month")).not.toBeInTheDocument();
  });

  it("invents no card when the payment method is unknown", () => {
    summary(mine(sub({ paymentMethod: null })));
    expect(screen.getByTestId("subscription-renewal")).toHaveTextContent(
      "Renews by itself on December 27, 2026.",
    );
  });

  it("tells whoever pays by hand the day of the notice, and asks to pay when it came", () => {
    summary(
      mine(
        sub({
          renewsAutomatically: false,
          paymentMethod: null,
          hasSavedPaymentMethod: false,
          renewalNoticeAt: "2026-12-20T12:00:00Z",
        }),
      ),
    );
    expect(screen.getByTestId("subscription-renewal")).toHaveTextContent(
      "You pay each period yourself. We remind you on December 20, 2026.",
    );
    expect(screen.queryByTestId("subscription-notice")).toBeNull();
  });

  it("shows the notice to pay once the day came", () => {
    summary(
      mine(
        sub({
          renewsAutomatically: false,
          paymentMethod: null,
          renewalNoticeAt: "2026-12-05T12:00:00Z",
        }),
      ),
    );
    expect(screen.getByTestId("subscription-notice")).toHaveAttribute("data-notice", "payDue");
  });

  it("writes a late payment by itself and by hand with different words", () => {
    const late = {
      status: "past_due",
      nextRetryAt: "2026-12-08T12:00:00Z",
      graceEndsAt: "2026-12-12T12:00:00Z",
    } as const;
    const { unmount } = summary(mine(sub(late)));
    expect(screen.getByTestId("subscription-notice")).toHaveTextContent(
      "The last charge did not go through. The payment provider tries again by itself. Next try: December 8, 2026. You keep your access until December 12, 2026.",
    );
    // The provider retries by itself: nothing to press (changing the card is for phase 2c)
    expect(screen.queryByTestId("pay-now")).not.toBeInTheDocument();
    unmount();
    summary(mine(sub({ ...late, renewsAutomatically: false, paymentMethod: null })));
    const notice = screen.getByTestId("subscription-notice");
    expect(notice).toHaveTextContent(
      "Your payment is late. You keep your access until December 12, 2026.",
    );
    expect(notice).not.toHaveTextContent("Next try");
    // Paid by hand: the button is there
    expect(screen.getByTestId("pay-now")).toBeInTheDocument();
  });

  it("warns that the trial ends, with the saved payment method or without it", () => {
    const trial = { status: "trialing", trialEndsAt: "2026-12-17T12:00:00Z" } as const;
    const { unmount } = summary(mine(sub(trial)));
    expect(screen.getByTestId("subscription-notice")).toHaveTextContent(
      "Your free trial ends on December 17, 2026. Then the saved payment method is charged.",
    );
    unmount();
    summary(
      mine(
        sub({
          ...trial,
          hasSavedPaymentMethod: false,
          paymentMethod: null,
          renewsAutomatically: false,
        }),
      ),
    );
    expect(screen.getByTestId("subscription-notice")).toHaveTextContent("choose how you will pay");
  });

  it("offers to resume a subscription that ends soon", () => {
    summary(mine(sub({ cancelAtPeriodEnd: true })));
    expect(screen.getByTestId("subscription-notice")).toHaveTextContent(
      "Your subscription ends on December 27, 2026. You keep your access until then and it is not charged again.",
    );
    expect(screen.getByRole("button", { name: "Resume subscription" })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Cancel subscription" })).toBeNull();
  });

  it("shows the change that waits, with a way to undo it", () => {
    summary(
      mine(
        sub({
          scheduledChange: {
            priceId: 1,
            planCode: "basic",
            planName: "Basic",
            quantity: null,
            amount: 900,
            currency: "USD",
            interval: "month",
            appliesAt: "2026-12-27T12:00:00Z",
          },
        }),
      ),
    );
    const change = screen.getByTestId("subscription-scheduled");
    expect(change).toHaveTextContent("Changes to Basic on December 27, 2026.");
    expect(within(change).getByRole("button", { name: "Undo the change" })).toBeInTheDocument();
  });

  it("says free plan and offers to choose one when there is no subscription", () => {
    summary(mine(null));
    expect(screen.getByTestId("subscription-free")).toHaveTextContent("Free");
    expect(screen.getByRole("link", { name: "Choose a plan" })).toHaveAttribute(
      "href",
      "/billing/plans",
    );
  });

  it("is read-only for whoever may not change the billing, and says whom to ask", () => {
    summary(mine(sub({ cancelAtPeriodEnd: true })), false);
    expect(screen.queryByRole("button")).toBeNull();
    expect(screen.queryByRole("link", { name: "Change plan" })).toBeNull();
    expect(screen.getByTestId("subscription-read-only")).toHaveTextContent(
      "Ask the owner or an admin",
    );
  });
});

const metric = (name: string, used: number, limit: number | null): UsageMetric => ({
  metric: name,
  period: "week",
  limit,
  used,
  remaining: limit === null ? null : limit - used,
  resetsAt: "2026-12-10T12:00:00Z",
});

describe("UsageBars", () => {
  const metrics = [
    metric("exports_per_month", 10, 50),
    metric("projects", 9, 10),
    metric("alerts", 5, 5),
    metric("reports_per_month", 120, null),
  ];

  it("draws a bar per metric with its level, 80 % warns and 100 % is in danger", () => {
    show(<UsageBars metrics={metrics} canChange />);
    const levels = screen
      .getAllByTestId("usage-metric")
      .map((item) => [item.getAttribute("data-metric"), item.getAttribute("data-level")]);
    expect(levels).toEqual([
      ["exports_per_month", "ok"],
      ["projects", "warning"],
      ["alerts", "danger"],
      ["reports_per_month", "unlimited"],
    ]);
    expect(screen.getByText("No limit", { selector: "p" })).toBeInTheDocument();
    expect(screen.getByText("10 of 50 used")).toBeInTheDocument();
    expect(screen.getByText("40 left")).toBeInTheDocument();
  });

  it("names the limit that was reached and offers to change the plan", () => {
    show(<UsageBars metrics={metrics} canChange />);
    const reached = screen.getByTestId("limit-reached");
    expect(reached).toHaveAttribute("data-kind", "upgrade");
    expect(reached).toHaveTextContent("You used all of alerts");
    expect(within(reached).getByRole("link", { name: "Change plan" })).toHaveAttribute(
      "href",
      "/billing/plans",
    );
  });

  it("sends whoever may not change the plan to the owner", () => {
    show(<UsageBars metrics={metrics} canChange={false} />);
    expect(screen.queryByRole("link", { name: "Change plan" })).toBeNull();
    expect(screen.getByTestId("limit-reached")).toHaveTextContent("Ask the owner or an admin");
  });

  it("says nothing is reached when every bar has room", () => {
    show(<UsageBars metrics={[metric("exports_per_month", 1, 50)]} canChange />);
    expect(screen.queryByTestId("limit-reached")).toBeNull();
  });
});

describe("LimitReached", () => {
  it("offers Change plan on a 402 (a better plan exists)", () => {
    show(<LimitReached notice={{ kind: "upgrade", metric: "exports_per_month" }} canChange />);
    expect(screen.getByTestId("limit-reached")).toHaveAttribute("data-kind", "upgrade");
    expect(screen.getByRole("link", { name: "Change plan" })).toBeInTheDocument();
  });

  it("only says to wait for the reset on a 429, with the date and no change of plan", () => {
    show(
      <LimitReached
        notice={{ kind: "wait", metric: "exports" }}
        resetsAt="2026-12-10T12:00:00Z"
        canChange
      />,
    );
    const wait = screen.getByTestId("limit-reached");
    expect(wait).toHaveAttribute("data-kind", "wait");
    expect(wait).toHaveTextContent("The count starts again on December 10, 2026.");
    expect(screen.queryByRole("link", { name: "Change plan" })).toBeNull();
  });
});
