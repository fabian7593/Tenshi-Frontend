// @vitest-environment jsdom
import { fireEvent, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { renderIntl } from "../../../../test/render";
import type { PlanView, PriceView } from "../plan-rules";

const { savePrice, refresh } = vi.hoisted(() => ({ savePrice: vi.fn(), refresh: vi.fn() }));
vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh, push: vi.fn() }) }));
vi.mock("../actions/plans", () => ({
  savePriceAction: savePrice,
  savePlanAction: vi.fn(),
  archivePriceAction: vi.fn(),
}));

import { PlanEditor } from "./plan-editor";
import { PriceCard } from "./price-card";

const month: PriceView = {
  id: 1,
  type: "recurring",
  amount: 1000,
  perSeat: false,
  currency: "USD",
  interval: "month",
  intervalCount: 1,
  periodCount: null,
  trialDays: 0,
  status: "active",
};
const plan = (patch: Partial<PlanView> = {}): PlanView => ({
  id: 4,
  code: "pro",
  name: "Pro",
  description: null,
  isDefault: false,
  isPublic: true,
  status: "active",
  prices: [month],
  features: [],
  limits: [
    { metric: "members", limit: 10, period: "lifetime" },
    { metric: "client_workspaces", limit: 3, period: "lifetime" },
    { metric: "exports_per_month", limit: 50, period: "month" },
  ],
  credits: [],
  activeSubscribers: 0,
  trialSubscribers: 0,
  translations: {},
  ...patch,
});
const draw = (value: PlanView | null, agencies = true) =>
  renderIntl(
    <PlanEditor
      plan={value}
      trialMode="end"
      creditsOn
      ai={{ pieces: [], ragOn: true, margins: null }}
      seats="on"
      agencies={agencies}
      languages={["en"]}
      can={{ create: true, update: true, priceCreate: true, priceUpdate: true }}
    />,
  );

beforeEach(() => {
  vi.clearAllMocks();
  window.matchMedia = vi.fn().mockReturnValue({ matches: true });
});

describe("the fields of a plan (3.1.27)", () => {
  it("the people and the client workspaces have a field of their own, apart from the limits of the app", () => {
    draw(plan());
    expect(screen.getByTestId("plan-limit-members")).toHaveValue("10");
    expect(screen.getByTestId("plan-limit-clientWorkspaces")).toHaveValue("3");
    expect(screen.getAllByTestId("limit-row")).toHaveLength(1);
    fireEvent.change(screen.getByTestId("plan-limit-members"), { target: { value: "25" } });
    expect(screen.getByTestId("price-includes")).toHaveTextContent("Up to 25 people");
  });

  it("an app without agencies does not ask for client workspaces, unless the plan already has them", () => {
    const { unmount } = draw(null, false);
    expect(screen.getByTestId("plan-limit-members")).toBeInTheDocument();
    expect(screen.queryByTestId("plan-limit-clientWorkspaces")).toBeNull();
    unmount();
    draw(plan(), false);
    expect(screen.getByTestId("plan-limit-clientWorkspaces")).toBeInTheDocument();
  });

  it("every field says what it is, and the credits of the AI are not mixed with the others", () => {
    draw(plan());
    const tips = screen.getAllByRole("button", { name: /^About / });
    expect(tips.length).toBeGreaterThanOrEqual(15);
    fireEvent.click(screen.getByRole("button", { name: "About AI credits each month" }));
    expect(screen.getByRole("note")).toHaveTextContent("given every month");
    expect(screen.getByTestId("section-credits")).toHaveTextContent("Other credits");
    const order = screen.getAllByTestId(/^section-/).map((item) => item.dataset.testid);
    expect(order.indexOf("section-ai")).toBeLessThan(order.indexOf("section-credits"));
  });

  it("a percent for 6 and 12 months makes their prices out of the monthly one", async () => {
    savePrice.mockResolvedValue({ ok: true });
    draw(plan());
    const button = screen.getByRole("button", { name: "Put the discount on sale" });
    expect(button).toBeDisabled();
    fireEvent.change(screen.getByTestId("term-6"), { target: { value: "10" } });
    expect(screen.getByText("They pay $54 every 6 months and save $6.")).toBeInTheDocument();
    fireEvent.change(screen.getByTestId("term-12"), { target: { value: "95" } });
    expect(screen.getByText("A whole number from 1 to 90.")).toBeInTheDocument();
    expect(button).toBeDisabled();
    fireEvent.change(screen.getByTestId("term-12"), { target: { value: "20" } });
    fireEvent.click(button);
    await waitFor(() => {
      expect(savePrice).toHaveBeenCalledTimes(2);
    });
    expect(savePrice).toHaveBeenNthCalledWith(
      1,
      4,
      null,
      expect.objectContaining({ amount: "54.00", interval: "month", intervalCount: "6" }),
      "USD",
    );
    expect(savePrice).toHaveBeenNthCalledWith(
      2,
      4,
      null,
      expect.objectContaining({ amount: "96.00", interval: "year", intervalCount: "1" }),
      "USD",
    );
    await waitFor(() => {
      expect(refresh).toHaveBeenCalled();
    });
  });

  it("a discount that would sell the AI at a loss is refused in words", async () => {
    savePrice.mockResolvedValue({ view: { kind: "refused", reason: "ai_at_a_loss" } });
    draw(plan());
    fireEvent.change(screen.getByTestId("term-12"), { target: { value: "90" } });
    fireEvent.click(screen.getByRole("button", { name: "Put the discount on sale" }));
    expect(await screen.findByText(/lower the discount or give fewer credits/)).toBeInTheDocument();
  });

  it("months already on sale say so, and without a monthly price there is nothing to count from", () => {
    const year = { ...month, id: 2, interval: "year" as const, amount: 9600 };
    const { unmount } = draw(plan({ prices: [month, year] }));
    expect(screen.getByTestId("term-12")).toBeDisabled();
    expect(screen.getByText(/On sale: \$96 per year, saves 20%/)).toBeInTheDocument();
    unmount();
    draw(plan({ prices: [year] }));
    expect(screen.getByTestId("terms-no-monthly")).toBeInTheDocument();
  });

  it("the card of the price page says what several months save and what a month ends up costing", () => {
    const year = { ...month, id: 2, interval: "year" as const, amount: 9600 };
    renderIntl(
      <PriceCard
        plan={plan({ prices: [month, year] })}
        price={year}
        featured={false}
        trial={{ kind: "none" }}
        action={null}
      />,
    );
    expect(screen.getByTestId("price-saving")).toHaveTextContent("Save 20% · $8 a month");
  });
});
