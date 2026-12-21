"use client";

import { useLocale, useTranslations } from "next-intl";
import { QuantityField } from "@/components/ui";
import { formatMoney, withPeriod } from "../money";
import type { PriceView } from "../plan-rules";
import { MAX_SEATS, totalFor } from "../seat-rules";
import { useFieldHelp } from "./use-field-help";
import { usePeriodText } from "./use-period-text";

/** Minus, the number of people and plus: the one control that says how many, in every screen that asks it. */
export function PeopleField({
  value,
  onChange,
  min = 1,
  disabled = false,
  describedBy,
}: {
  value: number;
  onChange: (value: number) => void;
  min?: number;
  disabled?: boolean;
  describedBy?: string;
}) {
  const t = useTranslations("billing.seats");
  const locale = useLocale();
  const help = useFieldHelp("subscription");
  return (
    <span data-testid="seat-picker">
      <QuantityField
        value={value}
        onValueChange={onChange}
        min={min}
        max={MAX_SEATS}
        locale={locale}
        label={t("people")}
        {...help("people", t("people"))}
        lessLabel={t("less")}
        moreLabel={t("more")}
        disabled={disabled}
        aria-describedby={describedBy}
      />
    </span>
  );
}

/**
 * How many people a price per person is for, with what they cost together beside it: "5 people · $35 per month". It is a
 * preview (the price times the people); what is charged is said by the backend. At the least number it says why it does
 * not go lower: the people who are in the company now need a place.
 */
export function SeatPicker({
  price,
  seats,
  min = 1,
  onChange,
}: {
  price: PriceView;
  seats: number;
  /** The fewest that can be chosen: the people there are now. */
  min?: number;
  onChange: (seats: number) => void;
}) {
  const t = useTranslations("billing.seats");
  const locale = useLocale();
  const period = usePeriodText();
  const total = withPeriod(
    formatMoney(totalFor(price, seats), price.currency, locale),
    period(price),
  );
  return (
    <div className="flex flex-col gap-2">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
        <PeopleField value={seats} onChange={onChange} min={min} />
        <p className="m-0 text-sm font-semibold" aria-live="polite" data-testid="seat-total">
          {t("total", { seats, price: total })}
        </p>
      </div>
      {min > 1 && seats <= min ? (
        <p className="m-0 text-[13px] text-muted" data-testid="seat-min">
          {t("min", { min })}
        </p>
      ) : null}
    </div>
  );
}
