// @vitest-environment jsdom
import { fireEvent, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { renderIntl } from "../../../../test/render";
import type { PlanOptions } from "../plan-options";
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
const known = { description: "What it does.", declared: true, available: true };
const options: PlanOptions = {
  groups: [
    { key: "company", name: "The company and its brand" },
    { key: "app", name: "Of your app" },
  ],
  features: [
    { code: "branding", name: "Its logo and its colors", group: "company", ...known },
    { code: "custom_domain", name: "Its own domain", group: "company", ...known, available: false },
  ],
  limits: [
    {
      metric: "exports_per_month",
      period: "month",
      name: "Exports",
      group: "app",
      ...known,
      whenEmpty: "unlimited",
      defaultValue: null,
      max: null,
    },
    {
      metric: "uploads.max_file_mb",
      period: "lifetime",
      name: "Largest file, in MB",
      group: "files",
      ...known,
      whenEmpty: "default",
      defaultValue: 25,
      max: null,
    },
  ],
  credits: [],
};
const draw = (value: PlanView | null, agencies = true) =>
  renderIntl(
    <PlanEditor
      plan={value}
      trialMode="end"
      creditsOn
      ai={{ pieces: [], ragOn: true, margins: null }}
      seats="on"
      agencies={agencies}
      options={options}
      languages={["en"]}
      currency="USD"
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
    expect(screen.queryByTestId("limit-row")).toBeNull();
    expect(screen.getByTestId("plan-limit-exports_per_month")).toHaveValue("50");
    expect(screen.getByLabelText("Exports per month")).toBeInTheDocument();
    fireEvent.change(screen.getByTestId("plan-limit-members"), { target: { value: "25" } });
    expect(screen.getByTestId("price-includes")).toHaveTextContent("Up to 25 people");
  });

  it("nobody types a code: the features are a list with switches, and what they do is written", () => {
    draw(plan({ features: ["old_reports"] }));
    const card = screen.getByTestId("price-includes");
    expect(screen.getByTestId("feature-branding")).toHaveTextContent("What it does.");
    // Off in the app and not in this plan: it would change nothing, so it is not offered
    expect(screen.queryByTestId("feature-custom_domain")).toBeNull();
    fireEvent.click(screen.getByRole("switch", { name: "Its logo and its colors" }));
    expect(card).toHaveTextContent("Your logo and colors");
    // One the plan already had and nobody declares stays, apart, until somebody turns it off
    expect(screen.getByTestId("features-app")).toHaveTextContent("Old reports");
    fireEvent.click(screen.getByRole("switch", { name: "Old reports" }));
    expect(card).not.toHaveTextContent("Old reports");
  });

  it("one of the app that nobody declared can still be added, folded, and a wrong name is told beside it", () => {
    draw(plan());
    fireEvent.change(screen.getByTestId("own-feature"), { target: { value: "with spaces" } });
    fireEvent.click(screen.getByRole("button", { name: "Add the feature" }));
    expect(screen.getByText(/It starts with a letter|it starts with a letter/)).toBeInTheDocument();
    fireEvent.change(screen.getByTestId("own-feature"), { target: { value: "priority_matching" } });
    fireEvent.click(screen.getByRole("button", { name: "Add the feature" }));
    expect(screen.getByRole("switch", { name: "Priority matching" })).toBeChecked();
    fireEvent.change(screen.getByTestId("own-credit"), { target: { value: "sms" } });
    fireEvent.click(screen.getByRole("button", { name: "Add this kind of credit" }));
    fireEvent.change(screen.getByTestId("plan-credit-sms"), { target: { value: "100" } });
    expect(screen.getByTestId("price-includes")).toHaveTextContent("100 Sms credits");
    // Erasing the number to write another one never takes the field away
    fireEvent.change(screen.getByTestId("plan-credit-sms"), { target: { value: "" } });
    expect(screen.getByTestId("plan-credit-sms")).toBeInTheDocument();
  });

  it("an empty limit says what it means, and a wrong one is told beside its field", () => {
    draw(plan({ limits: [] }));
    expect(screen.getByText("Empty: 25, the usual value of the app.")).toBeInTheDocument();
    fireEvent.change(screen.getByTestId("plan-limit-exports_per_month"), {
      target: { value: "many" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Save plan" }));
    expect(screen.getByLabelText("Exports per month")).toHaveAccessibleDescription(/not valid/);
  });

  it("the code of a new plan comes out of its name", () => {
    draw(null);
    fireEvent.change(screen.getByLabelText("Name", { exact: false, selector: "[name=name]" }), {
      target: { value: "Plan Básico" },
    });
    expect(screen.getByLabelText("Code", { selector: "[name=code]" })).toHaveValue("plan-basico");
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
    // Each section is a heading, so the groups inside it keep the order of the headings of the page
    expect(screen.getByRole("heading", { level: 2, name: "Limits" })).toBeInTheDocument();
    expect(screen.getByRole("heading", { level: 2, name: "Features" })).toBeInTheDocument();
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
