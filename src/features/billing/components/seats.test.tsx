// @vitest-environment jsdom
import { screen, waitFor } from "@testing-library/react";
import { useState } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { renderIntl } from "../../../../test/render";
import type { ChangeQuote } from "../change-rules";
import { EMPTY_PRICE, type PriceDraft } from "../plan-draft";
import type { PriceView } from "../plan-rules";
import type { SeatOfferView, SeatUse } from "../seat-rules";
import type { ChangeState, QuoteState } from "../state";
import type { SubscriptionPriceView } from "../subscription-rules";

const { refresh, quoteSeats, changeSeats } = vi.hoisted(() => ({
  refresh: vi.fn(),
  quoteSeats: vi.fn<(seats: number) => Promise<unknown>>(),
  changeSeats: vi.fn<(seats: number, key: string) => Promise<unknown>>(),
}));
vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh }) }));
vi.mock("../actions/seats", () => ({
  quoteSeatsAction: quoteSeats,
  changeSeatsAction: changeSeats,
  seatOfferAction: () => Promise.resolve(null),
}));

import { ChargeField } from "./charge-field";
import { SeatOffer } from "./seat-offer";
import { SeatPicker } from "./seat-picker";
import { SeatsLine } from "./seats-line";

const TEAM: PriceView = {
  id: 5,
  type: "recurring",
  amount: 700,
  perSeat: true,
  currency: "USD",
  interval: "month",
  intervalCount: 1,
  periodCount: null,
  trialDays: 0,
  status: "active",
};
const PAID: SubscriptionPriceView = {
  priceId: 5,
  amount: 700,
  perSeat: true,
  recurring: true,
  total: 2100,
  currency: "USD",
  interval: "month",
  intervalCount: 1,
};
const USE: SeatUse = { perSeat: true, quantity: 3, limit: 3, used: 2 };
const quote = (patch: Partial<ChangeQuote> = {}): ChangeQuote => ({
  kind: "upgrade",
  applies: "now",
  inTrial: false,
  fromPriceId: 5,
  toPriceId: 5,
  toPlanCode: "team",
  currency: "USD",
  currentAmount: 2100,
  newAmount: 3500,
  credit: 0,
  chargeNow: 700,
  leftoverCredit: 0,
  fromQuantity: 3,
  toQuantity: 5,
  addedSeatsUntil: "2026-12-24T12:00:00Z",
  effectiveAt: "2026-12-09T12:00:00Z",
  newPeriodStart: "2026-11-24T12:00:00Z",
  newPeriodEnd: "2026-12-24T12:00:00Z",
  over: [],
  ...patch,
});

beforeEach(() => {
  vi.clearAllMocks();
  quoteSeats.mockResolvedValue({ quote: quote() } satisfies QuoteState);
  changeSeats.mockResolvedValue({ ok: true } satisfies ChangeState);
});

describe("SeatPicker", () => {
  function Host({ min }: { min?: number }) {
    const [seats, setSeats] = useState(4);
    return <SeatPicker price={TEAM} seats={seats} min={min} onChange={setSeats} />;
  }

  it("says how many people and what they cost together, in the words of the language", async () => {
    const { user, unmount } = renderIntl(<Host />, { locale: "es" });
    expect(screen.getByTestId("seat-total")).toHaveTextContent("4 personas · 28 US$ al mes");
    await user.click(screen.getByRole("button", { name: "Una persona más" }));
    expect(screen.getByTestId("seat-total")).toHaveTextContent("5 personas · 35 US$ al mes");
    unmount();
    renderIntl(<Host />, { locale: "ja" });
    expect(screen.getByTestId("seat-total")).toHaveTextContent("4");
  });

  it("does not go below the people there are, and says why", async () => {
    const { user } = renderIntl(<Host min={3} />);
    expect(screen.queryByTestId("seat-min")).toBeNull();
    const less = screen.getByRole("button", { name: "One person less" });
    await user.click(less);
    await user.click(less);
    expect(screen.getByRole("spinbutton", { name: "Number of people" })).toHaveValue("3");
    expect(screen.getByTestId("seat-min")).toHaveTextContent("3 people are in now");
  });
});

describe("the dialog that changes the seats", () => {
  const open = async (payable = true, use = USE) => {
    const view = renderIntl(<SeatsLine use={use} price={PAID} canManage payable={payable} />);
    expect(screen.getByTestId("seats-used")).toHaveTextContent("2 of 3 in use");
    await view.user.click(screen.getByTestId("seats-change"));
    return view;
  };

  it("asks nothing for the number there is, and offers nothing to confirm", async () => {
    await open();
    expect(screen.getByTestId("seats-quote")).toHaveAttribute("data-state", "same");
    expect(screen.getByTestId("seats-confirm")).toBeDisabled();
    expect(quoteSeats).not.toHaveBeenCalled();
  });

  it("says what more seats cost with the numbers of the quote, and leads to the payment", async () => {
    const { user } = await open();
    const more = screen.getByRole("button", { name: "One person more" });
    await user.click(more);
    await user.click(more);
    const pay = await screen.findByTestId("seats-pay");
    expect(screen.getByTestId("seats-quote")).toHaveTextContent(
      "Today you pay $7 for 2 more seats, until December 24, 2026. After that, $35 per month. Your billing date does not change.",
    );
    expect(pay).toHaveAttribute("href", "/billing/checkout?kind=seats&seats=5");
    expect(quoteSeats).toHaveBeenLastCalledWith(5);
  });

  it("confirms here what charges nothing: fewer seats wait for the end of the period", async () => {
    quoteSeats.mockResolvedValue({
      quote: quote({
        kind: "downgrade",
        applies: "period_end",
        chargeNow: 0,
        newAmount: 1400,
        toQuantity: 2,
        addedSeatsUntil: null,
        effectiveAt: "2026-12-24T12:00:00Z",
      }),
    } satisfies QuoteState);
    changeSeats.mockResolvedValue({
      ok: true,
      scheduled: true,
      effectiveAt: "2026-12-24T12:00:00Z",
    } satisfies ChangeState);
    const { user } = await open();
    await user.click(screen.getByRole("button", { name: "One person less" }));
    await waitFor(() => {
      expect(screen.getByTestId("seats-quote")).toHaveTextContent(
        "From December 24, 2026 you will have 2 seats and pay $14 per month. Nothing changes today.",
      );
    });
    // Two people are in: it does not go lower
    expect(screen.getByTestId("seat-min")).toBeInTheDocument();
    await user.click(screen.getByTestId("seats-confirm"));
    expect(changeSeats).toHaveBeenCalledWith(2, expect.any(String));
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(refresh).toHaveBeenCalled();
  });

  it("says how many people are over when somebody came in meanwhile", async () => {
    const over = [{ metric: "members", used: 4, limit: 2, members: 3, invitations: 1 }];
    quoteSeats.mockResolvedValue({
      quote: quote({ kind: "downgrade", chargeNow: 0, toQuantity: 2, over }),
    } satisfies QuoteState);
    const { user } = await open();
    await user.click(screen.getByRole("button", { name: "One person less" }));
    expect(
      await screen.findByText(/You have 4 people, counting invitations, and chose 2 seats/),
    ).toBeInTheDocument();
    expect(screen.getByRole("link", { name: /members/i })).toHaveAttribute("href", "/org/members");
    expect(screen.getByTestId("seats-confirm")).toBeDisabled();
  });

  it("has no way to pay where the app has none, and says it", async () => {
    const { user } = await open(false);
    await user.click(screen.getByRole("button", { name: "One person more" }));
    await waitFor(() => {
      expect(screen.getByTestId("seats-quote")).toHaveAttribute("data-state", "ready");
    });
    expect(screen.queryByTestId("seats-pay")).toBeNull();
    expect(screen.getByTestId("seats-confirm")).toBeDisabled();
  });
});

describe("SeatsLine", () => {
  it("has no button for who does not manage the billing, nor on a price paid for a fixed time", () => {
    const { unmount } = renderIntl(<SeatsLine use={USE} price={PAID} canManage={false} payable />);
    expect(screen.queryByTestId("seats-change")).toBeNull();
    unmount();
    renderIntl(<SeatsLine use={USE} price={{ ...PAID, recurring: false }} canManage payable />);
    expect(screen.queryByTestId("seats-change")).toBeNull();
    expect(screen.getByText(/paid for a fixed time/)).toBeInTheDocument();
  });
});

describe("SeatOffer, when the next person does not fit", () => {
  const full: SeatOfferView = {
    use: { ...USE, used: 3 },
    canManage: true,
    payable: true,
    price: PAID,
    quote: quote({ chargeNow: 350, newAmount: 2800, toQuantity: 4 }),
  };

  it("sells one more seat with its price and comes back to invite", () => {
    renderIntl(<SeatOffer offer={full} />);
    expect(screen.getByRole("heading", { name: "All 3 seats are taken" })).toBeInTheDocument();
    expect(screen.getByTestId("seat-offer-price")).toHaveTextContent(
      "Today you pay $3.50, until December 24, 2026. After that, $28 per month for 4 seats.",
    );
    expect(screen.getByTestId("seat-buy")).toHaveAttribute(
      "href",
      "/billing/checkout?kind=seats&seats=4&from=invitations",
    );
  });

  it("gives the seat at once when there is nothing to charge", async () => {
    const free = { ...full, quote: quote({ chargeNow: 0, newAmount: 2800, toQuantity: 4 }) };
    const { user } = renderIntl(<SeatOffer offer={free} />);
    expect(screen.getByTestId("seat-offer-price")).toHaveTextContent("No charge today.");
    await user.click(screen.getByTestId("seat-buy"));
    expect(changeSeats).toHaveBeenCalledWith(4, expect.any(String));
    expect(await screen.findByTestId("seat-offer-done")).toHaveTextContent(
      "You have 4 seats and can invite now.",
    );
  });

  it("tells whoever cannot pay whom to ask, without a price", () => {
    renderIntl(<SeatOffer offer={{ ...full, canManage: false, quote: null }} />);
    expect(screen.getByText(/Ask the owner or an admin/)).toBeInTheDocument();
    expect(screen.queryByTestId("seat-buy")).toBeNull();
    expect(screen.queryByTestId("seat-offer-price")).toBeNull();
  });
});

describe("ChargeField: per company or per person", () => {
  function Host({
    start = {},
    seats = "on",
    agency = false,
  }: {
    start?: Partial<PriceDraft>;
    seats?: "on" | "off";
    agency?: boolean;
  }) {
    const [draft, setDraft] = useState<PriceDraft>({ ...EMPTY_PRICE, amount: "7", ...start });
    return (
      <ChargeField
        draft={draft}
        onChange={(perSeat) => {
          setDraft({ ...draft, perSeat });
        }}
        amount={700}
        currency="USD"
        seats={seats}
        people={null}
        agency={agency}
        error={undefined}
        name="charge"
      />
    );
  }

  it("shows with an example what each one means, and it changes by itself", async () => {
    const { user } = renderIntl(<Host />, { locale: "es" });
    expect(screen.getByTestId("charge-example")).toHaveTextContent(
      "Con 5 personas o con 100, la empresa paga 7 US$ al mes.",
    );
    await user.click(screen.getByRole("radio", { name: /Por persona/ }));
    expect(screen.getByTestId("charge-example")).toHaveTextContent(
      "5 personas pagan 35 US$ al mes.",
    );
  });

  it("does not offer per person for a price paid once, nor with the seats off, and says why", () => {
    const { unmount } = renderIntl(<Host start={{ type: "lifetime", perSeat: true }} />);
    expect(screen.getByRole("radio", { name: /Per person/ })).toBeDisabled();
    expect(screen.getByRole("radio", { name: /Per company/ })).toBeChecked();
    expect(screen.getByText(/Not for a price paid once/)).toBeInTheDocument();
    unmount();
    renderIntl(<Host seats="off" />);
    expect(screen.getByRole("radio", { name: /Per person/ })).toBeDisabled();
    // Why, in words: no key of the configuration on screen
    expect(screen.getByText(/Charging per person is off in this app/)).toBeInTheDocument();
    expect(screen.queryByText(/TENANCY/)).toBeNull();
  });

  it("warns, without blocking, that an agency gives that many people to each client", async () => {
    const { user } = renderIntl(<Host agency />);
    expect(screen.queryByTestId("charge-agency")).toBeNull();
    await user.click(screen.getByRole("radio", { name: /Per person/ }));
    expect(screen.getByTestId("charge-agency")).toBeInTheDocument();
  });
});
