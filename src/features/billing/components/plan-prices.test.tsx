// @vitest-environment jsdom
import { fireEvent, screen, waitFor, within } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { renderIntl } from "../../../../test/render";
import type { MarginsView } from "../plan-ai";
import { NO_OPTIONS } from "../plan-options";
import type { PlanView, PriceView } from "../plan-rules";
import { keepUnsold } from "../unsold-price";

const mocks = vi.hoisted(() => ({ savePlan: vi.fn(), savePrice: vi.fn(), push: vi.fn() }));
vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh: vi.fn(), push: mocks.push }) }));
vi.mock("../actions/plans", () => ({
  savePlanAction: mocks.savePlan,
  savePriceAction: mocks.savePrice,
  archivePriceAction: vi.fn(),
}));

import { PlanEditor } from "./plan-editor";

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
  limits: [],
  credits: [{ type: "ai", credits: 1000 }],
  activeSubscribers: 0,
  trialSubscribers: 0,
  translations: {},
  ...patch,
});
const margins = (of: MarginsView["plan"] = null): MarginsView => ({
  worstUsdPerCredit: 0.001,
  worstUsdPerCreditStandard: 0.001,
  planMaxPercent: 35,
  plan: of,
});
const draw = (value: PlanView | null, money: MarginsView = margins()) =>
  renderIntl(
    <PlanEditor
      plan={value}
      trialMode="end"
      creditsOn
      ai={{
        pieces: ["attachments", "agents", "complete", "search", "share"],
        ragOn: true,
        margins: money,
      }}
      seats="on"
      agencies={false}
      options={NO_OPTIONS}
      languages={["en"]}
      currency="USD"
      can={{ create: true, update: true, priceCreate: true, priceUpdate: true }}
    />,
  );
const type = (id: string, value: string) => {
  fireEvent.change(screen.getByTestId(id), { target: { value } });
};
const loss = { view: { kind: "refused", reason: "ai_at_a_loss" } };

beforeEach(() => {
  vi.resetAllMocks();
  keepUnsold(null);
  window.matchMedia = vi.fn().mockReturnValue({ matches: true });
});

describe("a new plan whose price is refused", () => {
  /** Makes the plan with a price of 10.00 a month and the discounts, and opens its page as the browser would. */
  const make = async (terms: Partial<Record<"6" | "12", string>>, sold: PriceView[]) => {
    mocks.savePlan.mockResolvedValue({ ok: true, plan: plan() });
    const { unmount } = draw(null);
    fireEvent.change(screen.getByLabelText("Name"), { target: { value: "Pro" } });
    fireEvent.change(screen.getByLabelText("Code"), { target: { value: "pro" } });
    fireEvent.change(screen.getByLabelText(/^Amount/), { target: { value: "10" } });
    for (const [months, percent] of Object.entries(terms)) type(`term-${months}`, percent);
    fireEvent.click(screen.getByRole("button", { name: "Create plan" }));
    await waitFor(() => {
      expect(mocks.push).toHaveBeenCalledWith("/platform/plans/4");
    });
    unmount();
    draw(plan({ prices: sold }));
    return screen.getByTestId("plan-unsold");
  };

  it("says the plan was saved, which price was not, and why", async () => {
    mocks.savePrice.mockResolvedValue(loss);
    const notice = await make({ "6": "10", "12": "20" }, []);
    expect(mocks.savePrice).toHaveBeenCalledTimes(1);
    expect(notice).toHaveTextContent("The plan was saved.");
    expect(notice).toHaveTextContent("Its price, $10 per month, was not put on sale.");
    expect(notice).toHaveTextContent("the AI of the plan could cost more than it leaves");
    expect(notice).toHaveTextContent(
      "The discounts for 6 and 12 months were not put on sale either.",
    );
    expect(notice).toHaveTextContent("Add it below, under “Prices”.");
  });

  it("names the discount that was refused, and what was saved before it", async () => {
    mocks.savePrice.mockResolvedValueOnce({ ok: true }).mockResolvedValueOnce({ ok: true });
    mocks.savePrice.mockResolvedValue(loss);
    const six = { ...month, id: 2, intervalCount: 6, amount: 5400 };
    const notice = await make({ "6": "10", "12": "80" }, [month, six]);
    expect(notice).toHaveTextContent(
      "The plan, its monthly price and the discount for 6 months were saved.",
    );
    expect(notice).toHaveTextContent("The discount for 12 months, $24 per year, was not put on");
    expect(notice).not.toHaveTextContent("either");
  });

  it("says when only the plan and its monthly price were saved", async () => {
    mocks.savePrice.mockResolvedValueOnce({ ok: true }).mockResolvedValue({});
    const notice = await make({ "12": "80" }, [month]);
    expect(notice).toHaveTextContent("The plan and its monthly price were saved.");
    expect(notice).toHaveTextContent("The discount for 12 months");
  });

  it("is only on the page of that plan, until the price is on sale", () => {
    const year = { ...month, id: 2, interval: "year" as const, amount: 2400 };
    const refused = { price: year, view: { kind: "unavailable" as const } };
    const open = (value: PlanView) => {
      keepUnsold({ planId: 4, prices: [month, year], refused });
      const { unmount } = draw(value);
      const shown = screen.queryByTestId("plan-unsold") !== null;
      unmount();
      return shown;
    };
    expect(open(plan())).toBe(true);
    expect(open(plan({ id: 5 }))).toBe(false);
    expect(open(plan({ prices: [month, year] }))).toBe(false);
    // Leaving the page forgets it
    draw(plan());
    expect(screen.queryByTestId("plan-unsold")).toBeNull();
  });

  it("a price paid once in a plan with AI credits says what to do instead", () => {
    const once: PriceView = { ...month, type: "lifetime", interval: null, amount: 9900 };
    keepUnsold({
      planId: 4,
      prices: [once],
      refused: { price: once, view: { kind: "refused", reason: "ai_at_a_loss" } },
    });
    draw(plan({ prices: [] }));
    expect(screen.getByTestId("plan-unsold")).toHaveTextContent(/\$99.*sell them as packs/);
  });
});

describe("the discount of a plan that exists", () => {
  it("names the one that was refused", async () => {
    mocks.savePrice.mockResolvedValue(loss);
    draw(plan());
    type("term-12", "80");
    fireEvent.click(screen.getByRole("button", { name: "Put the discount on sale" }));
    const section = screen.getByTestId("term-discounts");
    expect(await within(section).findByRole("alert")).toHaveTextContent(
      /The discount for 12 months, \$24 per year, was not put on sale\..*lower the discount/,
    );
  });
});

describe("the panel “Can this plan lose money?”", () => {
  const saved = {
    priceUsd: 10,
    lifetime: false,
    credits: 1000,
    maxAiCostUsd: 1,
    advancedAi: false,
    freeModelsOnly: false,
  };

  it("counts the discount that is being typed in a plan that exists", () => {
    draw(plan(), margins(saved));
    const risk = screen.getByTestId("plan-ai-risk");
    expect(risk).toHaveTextContent("Good");
    expect(risk).toHaveTextContent("$1 of $10 (10%)");
    type("term-12", "80");
    expect(risk).toHaveTextContent("Too high");
    expect(risk).toHaveTextContent("$1 of $2 (50%)");
    expect(risk).toHaveTextContent("it will be refused");
    // What is typed and is not a percent counts for nothing, and does not stop the plan from being saved
    type("term-12", "95");
    expect(risk).toHaveTextContent("Good");
    fireEvent.click(screen.getByRole("button", { name: "Save plan" }));
    expect(mocks.savePlan).toHaveBeenCalledTimes(1);
  });

  it("a new plan paid once with AI credits is refused, not good", () => {
    draw(null);
    type("plan-ai-credits", "1000");
    const risk = screen.getByTestId("plan-ai-risk");
    expect(risk).toHaveTextContent("Good");
    fireEvent.change(screen.getByLabelText(/^Amount/), { target: { value: "99" } });
    fireEvent.click(screen.getByRole("radio", { name: /^Paid once/ }));
    expect(risk).toHaveTextContent("Too high");
    expect(risk).toHaveTextContent(
      "Its credits can cost $1 every month, and the plan is paid once",
    );
    expect(risk).toHaveTextContent("a plan that is paid once cannot give AI credits every month");
  });
});

describe("the pieces of the AI", () => {
  it("each switch says what it is", () => {
    draw(null);
    for (const name of [
      "Files in the chat",
      "Agents",
      "Complete with AI",
      "Search by meaning",
      "Share conversations",
    ])
      expect(screen.getByRole("button", { name: `About ${name}` })).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "About Search by meaning" }));
    expect(screen.getByRole("note")).toHaveTextContent("“days off” finds “Vacation policy”.");
  });
});
