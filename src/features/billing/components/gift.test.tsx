// @vitest-environment jsdom
import { fireEvent, screen, waitFor, within } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { renderIntl } from "../../../../test/render";
import type { SubscriptionRow } from "../admin-rules";
import type { PlanView, PriceView } from "../plan-rules";
import type { SubscriptionState } from "../state";
import type { MySubscription, SubscriptionView } from "../subscription-rules";
import { CheckoutOrder } from "./checkout-order";
import { CompanyPlanCard } from "./company-plan-card";
import { GiveDialog } from "./give-dialog";
import { PlanChooser } from "./plan-chooser";
import { SubscriptionSummary } from "./subscription-summary";

vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh: () => undefined }) }));
vi.mock("../actions/subscription", () => ({
  consumePlanIntentAction: () => Promise.resolve(),
  startTrialAction: vi.fn(),
  resumeSubscriptionAction: vi.fn(),
  undoChangeAction: vi.fn(),
  cancelSubscriptionAction: vi.fn(),
}));
const give = vi.fn<(...args: unknown[]) => Promise<SubscriptionState>>(() =>
  Promise.resolve({ ok: true }),
);
const change = vi.fn<(...args: unknown[]) => Promise<SubscriptionState>>(() =>
  Promise.resolve({ ok: true }),
);
vi.mock("../actions/subscriptions-admin", () => ({
  giveSubscriptionAction: (...args: unknown[]) => give(...args),
  searchTargetsAction: () => Promise.resolve({ targets: [] }),
  changeGiftAction: (...args: unknown[]) => change(...args),
  extendSubscriptionAction: vi.fn(),
  cancelSubscriptionAtEndAction: vi.fn(),
  endSubscriptionNowAction: vi.fn(),
}));

const gift = (patch: Partial<SubscriptionView> = {}): SubscriptionView => ({
  id: 7,
  status: "active",
  planCode: "pro",
  quantity: null,
  currentPeriodStart: "2026-12-01T12:00:00Z",
  currentPeriodEnd: "2027-01-01T12:00:00Z",
  cancelAtPeriodEnd: false,
  trialEndsAt: null,
  pastDueSince: null,
  nextRetryAt: null,
  graceEndsAt: null,
  hasSavedPaymentMethod: false,
  renewsAutomatically: false,
  renewalNoticeAt: null,
  complimentary: true,
  endsAt: null,
  scheduledChange: null,
  paymentMethod: null,
  price: null,
  nextCharge: null,
  ...patch,
});
const mine = (subscription: SubscriptionView): MySubscription => ({
  plan: {
    code: "pro",
    name: "Pro",
    amount: 1900,
    currency: "USD",
    interval: "month",
    isDefault: false,
  },
  subscription,
  trialAvailable: false,
  ownerCredit: [],
  covered: false,
  seats: null,
});
const company = { kind: "company", id: "org-1", label: "Acme Inc." } as const;
const plans = [{ code: "pro", name: "Pro" }];

beforeEach(() => {
  give.mockClear();
  change.mockClear();
});

describe("GiveDialog", () => {
  const open = async (seatsOn = true) => {
    const view = renderIntl(
      <GiveDialog
        fixed={company}
        plans={plans}
        single={false}
        seatsOn={seatsOn}
        onClose={() => undefined}
      />,
    );
    await view.user.click(screen.getByRole("combobox", { name: "Plan" }));
    await view.user.click(screen.getByRole("option", { name: "Pro" }));
    return view;
  };
  const submit = () => screen.getByRole("button", { name: "Give plan" });

  it("offers the three lengths and says in one line that nothing is charged", async () => {
    await open();
    const lengths = screen.getByRole("radiogroup", { name: "How long it lasts" });
    expect(within(lengths).getAllByRole("radio")).toHaveLength(3);
    expect(screen.getByRole("radio", { name: /No end date/ })).toBeChecked();
    expect(screen.getByTestId("gift-note")).toHaveTextContent(
      "Nothing is charged. If the company buys a plan, the complimentary one ends.",
    );
    // The day is asked only for "until a date"
    expect(screen.queryByLabelText("Last day")).toBeNull();
  });

  it("gives a plan with no end, and for one period", async () => {
    const { user } = await open();
    await user.click(submit());
    expect(give).toHaveBeenLastCalledWith("company", "org-1", "pro", "forever", "", null);
    await user.click(screen.getByRole("radio", { name: /One period/ }));
    // The button is off until the save before it ends
    await waitFor(() => {
      expect(submit()).toBeEnabled();
    });
    await user.click(submit());
    expect(give).toHaveBeenLastCalledWith("company", "org-1", "pro", "period", "", null);
  });

  it("may say how many people fit, and refuses what is not a whole number", async () => {
    const { user, unmount } = await open();
    const people = screen.getByLabelText("People");
    await user.type(people, "2.5");
    expect(screen.getByText("Write a whole number from 1 to 100,000.")).toBeInTheDocument();
    expect(submit()).toBeDisabled();
    await user.clear(people);
    await user.type(people, "10");
    await user.click(submit());
    expect(give).toHaveBeenLastCalledWith("company", "org-1", "pro", "forever", "", 10);
    unmount();
    // Where nobody counts the people, there is nothing to ask
    await open(false);
    expect(screen.queryByLabelText("People")).toBeNull();
  });

  it("asks for a future day when it lasts until a date", async () => {
    const { user } = await open();
    await user.click(screen.getByRole("radio", { name: /Until a date/ }));
    expect(submit()).toBeDisabled();
    const day = screen.getByLabelText(/Last day/, { selector: "input" });
    fireEvent.change(day, { target: { value: "2020-01-01" } });
    expect(screen.getByText("The day must be in the future.")).toBeInTheDocument();
    expect(submit()).toBeDisabled();
    fireEvent.change(day, { target: { value: "2099-06-30" } });
    await user.click(submit());
    expect(give).toHaveBeenLastCalledWith("company", "org-1", "pro", "until", "2099-06-30", null);
  });

  it("writes what the backend refused next to the day, not as a general failure", async () => {
    give.mockResolvedValueOnce({
      view: {
        kind: "refused",
        issues: [{ field: "current_period_end", code: "out_of_range" }],
      },
    });
    const { user } = await open();
    await user.click(screen.getByRole("radio", { name: /Until a date/ }));
    fireEvent.change(screen.getByLabelText(/Last day/, { selector: "input" }), {
      target: { value: "2099-06-30" },
    });
    await user.click(submit());
    expect(await screen.findByText("The day must be in the future.")).toBeInTheDocument();
    expect(screen.getByLabelText(/Last day/, { selector: "input" })).toHaveAttribute(
      "aria-invalid",
      "true",
    );
    expect(screen.getAllByRole("alert")).toHaveLength(1);
  });
});

describe("the mark of a complimentary plan", () => {
  const row = (patch: Partial<SubscriptionRow> = {}): SubscriptionRow => ({
    ...gift(),
    planName: "Pro",
    organizationId: "org-1",
    organizationName: "Acme Inc.",
    ownerName: "Olga Owner",
    ownerEmail: "olga@example.com",
    userId: null,
    ...patch,
  });
  const card = (subscription: SubscriptionRow) =>
    renderIntl(
      <CompanyPlanCard
        company={{ id: "org-1", name: "Acme Inc.", coveredBy: null }}
        row={subscription}
        plans={plans}
        seatsOn
        permissions={["subscription.update"]}
      />,
    );

  it("shows its seats, and changes only them when the plan stays", async () => {
    const { user, unmount } = card(row({ quantity: 10 }));
    const plan = screen.getByTestId("company-plan-card");
    expect(plan).toHaveTextContent("Seats10");
    await user.click(within(plan).getByRole("button", { name: "Change plan" }));
    const dialog = screen.getByRole("dialog");
    const save = within(dialog).getByRole("button", { name: "Change plan" });
    const people = within(dialog).getByLabelText("People");
    expect(people).toHaveValue("10");
    expect(save).toBeDisabled();
    await user.clear(people);
    await user.type(people, "15");
    await user.click(save);
    expect(change).toHaveBeenLastCalledWith(7, { seats: 15 });
    unmount();
    card(row());
    expect(screen.getByTestId("company-plan-card")).not.toHaveTextContent("Seats");
  });

  it("is next to the plan in the page of the company, with no end date to move", () => {
    card(row());
    const plan = screen.getByTestId("company-plan-card");
    expect(within(plan).getByTestId("complimentary-badge")).toHaveTextContent("Complimentary");
    expect(plan).toHaveTextContent("No end date");
    expect(within(plan).queryByRole("button", { name: "Extend the end" })).toBeNull();
    expect(
      within(plan).getByRole("button", { name: "Cancel at the end of the period" }),
    ).toBeInTheDocument();
  });

  it("shows the real end of the gift, not the one of its free period; a paid plan has no mark", () => {
    const { unmount } = card(row({ endsAt: "2027-06-30T12:00:00Z" }));
    expect(screen.getByTestId("company-plan-card")).toHaveTextContent("June 30, 2027");
    expect(screen.getByRole("button", { name: "Extend the end" })).toBeInTheDocument();
    unmount();
    card(row({ complimentary: false }));
    expect(screen.queryByTestId("complimentary-badge")).toBeNull();
    expect(screen.getByTestId("company-plan-card")).toHaveTextContent("January 1, 2027");
  });
});

describe("the billing page of who received the plan", () => {
  const summary = (subscription: SubscriptionView, canManage = true) =>
    renderIntl(
      <SubscriptionSummary
        data={mine(subscription)}
        now="2026-12-09T12:00:00Z"
        canManage={canManage}
        single={false}
        payable
        cancelReasons={["other"]}
      />,
    );

  it("says it is free and has no end, and offers only the plans", () => {
    summary(gift());
    const card = screen.getByTestId("subscription-gift");
    expect(card).toHaveTextContent("You have the Pro plan for free, a gift from the platform.");
    expect(card).toHaveTextContent("It has no end date.");
    expect(card).toHaveTextContent("If you buy a plan, it takes the place of this one.");
    expect(screen.getByRole("link", { name: "See plans" })).toHaveAttribute(
      "href",
      "/billing/plans",
    );
    expect(screen.queryByRole("button")).toBeNull();
    expect(screen.queryByTestId("subscription-next-charge")).toBeNull();
    expect(screen.queryByTestId("subscription-renewal")).toBeNull();
  });

  it("says until when it lasts, in the language of the person", () => {
    const until = { endsAt: "2027-06-30T12:00:00Z" };
    const { unmount } = summary(gift(until));
    expect(screen.getByTestId("subscription-gift-end")).toHaveTextContent(
      "It lasts until June 30, 2027.",
    );
    unmount();
    renderIntl(
      <SubscriptionSummary
        data={mine(gift(until))}
        now="2026-12-09T12:00:00Z"
        canManage
        single={false}
        payable
        cancelReasons={[]}
      />,
      { locale: "es" },
    );
    const card = screen.getByTestId("subscription-gift");
    expect(card).toHaveTextContent("Tienes el plan Pro gratis, regalo de la plataforma.");
    expect(card).toHaveTextContent("Dura hasta el 30 de junio de 2027.");
  });

  it("tells who may not change the billing whom to ask", () => {
    summary(gift(), false);
    expect(screen.queryByRole("link", { name: "See plans" })).toBeNull();
    expect(screen.getByTestId("subscription-read-only")).toBeInTheDocument();
  });
});

describe("buying while on a gift", () => {
  const price = (id: number, amount: number): PriceView => ({
    id,
    type: "recurring",
    amount,
    perSeat: false,
    currency: "USD",
    interval: "month",
    intervalCount: 1,
    periodCount: null,
    trialDays: 14,
    status: "active",
  });
  const plan = (code: string, name: string, prices: PriceView[]): PlanView => ({
    id: prices.length,
    code,
    name,
    description: null,
    isDefault: prices.length === 0,
    isPublic: true,
    status: "active",
    prices,
    features: [],
    limits: [],
    credits: [],
    activeSubscribers: 0,
    trialSubscribers: 0,
    translations: {},
  });

  it("says before buying that the plan bought replaces the free one, and offers no trial", () => {
    renderIntl(
      <PlanChooser
        plans={[
          plan("free", "Free", []),
          plan("pro", "Pro", [price(1, 1900)]),
          plan("agency", "Agency", [price(2, 4900)]),
        ]}
        trialMode="end"
        now="2026-12-09T12:00:00Z"
        mine={mine(gift())}
        canManage
        intent={null}
        payable
      />,
    );
    expect(screen.getByTestId("choose-gift")).toHaveTextContent(
      "You have Pro for free. If you buy a plan, it replaces the free one right away.",
    );
    const offers = screen
      .getAllByTestId("choose-card")
      .map((card) => [card.getAttribute("data-plan"), card.getAttribute("data-offer")]);
    expect(offers).toEqual([
      ["free", "none"],
      ["pro", "current"],
      ["agency", "buy"],
    ]);
    for (const trial of screen.getAllByTestId("price-trial")) expect(trial).toBeEmptyDOMElement();
  });

  it("repeats it in the summary of the checkout", () => {
    const order = {
      kind: "buy",
      planName: "Agency",
      interval: "month",
      intervalCount: 1,
      currency: "USD",
      amount: 4900,
      dueNow: 4900,
      quote: null,
      trialDays: 0,
      chargeOn: null,
    } as const;
    const { unmount } = renderIntl(<CheckoutOrder order={order} endsGift />);
    expect(screen.getByTestId("checkout-gift-note")).toHaveTextContent(
      "When you pay, this plan replaces the free one you have now.",
    );
    unmount();
    renderIntl(<CheckoutOrder order={order} />);
    expect(screen.queryByTestId("checkout-gift-note")).toBeNull();
  });
});
