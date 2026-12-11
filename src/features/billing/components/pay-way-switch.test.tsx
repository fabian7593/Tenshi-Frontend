// @vitest-environment jsdom
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { NextIntlClientProvider } from "next-intl";
import { expect, it, vi } from "vitest";
import { waysOf, type PriceView } from "../plan-rules";
import en from "../messages/en.json";
import es from "../messages/es.json";
import { PayWaySwitch } from "./pay-way-switch";

const price = (id: number, patch: Partial<PriceView> = {}): PriceView => ({
  id,
  type: "recurring",
  amount: 1900,
  perSeat: false,
  currency: "USD",
  interval: "month",
  intervalCount: 1,
  periodCount: null,
  trialDays: 0,
  status: "active",
  ...patch,
});
const year = price(2, { interval: "year" });
const prepaid = price(3, { type: "prepaid", periodCount: 3 });
const forLife = price(4, { type: "lifetime", interval: null });

function show(prices: PriceView[], locale: "en" | "es" = "en") {
  const ways = waysOf([{ prices }]);
  const onChange = vi.fn();
  const drawn = render(
    <NextIntlClientProvider locale={locale} timeZone="UTC" messages={locale === "en" ? en : es}>
      <PayWaySwitch ways={ways} value={ways[0]?.key ?? null} onChange={onChange} saving={null} />
    </NextIntlClientProvider>,
  );
  return { ...drawn, onChange, ways };
}

it("draws nothing when there is one way of paying", () => {
  expect(show([price(1)]).container).toBeEmptyDOMElement();
});

it("names every way in the language of the person, and tells the one that is pressed", async () => {
  const { onChange, ways } = show([price(1), prepaid, forLife], "es");
  const buttons = screen.getAllByRole("button");
  expect(buttons.map((button) => button.textContent)).toEqual([
    "Mensual",
    "3 meses en un pago",
    "Pago único",
  ]);
  expect(buttons[0]).toHaveAttribute("aria-pressed", "true");
  await userEvent.setup().click(screen.getByRole("button", { name: "Pago único" }));
  expect(onChange).toHaveBeenCalledWith(ways[2]?.key);
});

it("is a list when the options do not fit in one line of a phone", () => {
  show([price(1), year, price(5, { intervalCount: 3 }), prepaid, forLife]);
  expect(screen.queryByRole("button")).toBeNull();
  expect(screen.getByRole("combobox", { name: "Billing period" })).toHaveTextContent("Monthly");
});
