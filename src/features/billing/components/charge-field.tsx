"use client";

import { useLocale, useTranslations } from "next-intl";
import { Field, InlineAlert, RadioGroup } from "@/components/ui";
import { formatMoney, withPeriod } from "../money";
import { isPerSeat, readWhole, type PriceDraft } from "../plan-draft";
import { totalFor } from "../seat-rules";
import { useFieldHelp } from "./use-field-help";
import { usePeriodText } from "./use-period-text";

/**
 * Whether the platform can charge per person: `on`; `off`, the companies exist but their seats are turned off; `none`, every
 * person pays for their own account, so the question is not asked.
 */
export type SeatPricing = "on" | "off" | "none";

/** The people of the example under the choice. */
const PEOPLE = 5;

/**
 * "Charged: per company or per person", with an example that changes with the amount and the period: "5 people pay $35 per
 * month". Per person is not offered for a price paid once nor where the seats are off, and the option says why.
 */
export function ChargeField({
  draft,
  onChange,
  amount,
  currency,
  seats,
  agency,
  people,
  error,
  name,
}: {
  draft: PriceDraft;
  onChange: (perSeat: boolean) => void;
  /** What was typed, in minor units; `null` while it is not a number. */
  amount: number | null;
  currency: string;
  seats: Exclude<SeatPricing, "none">;
  /** The plan is for agencies: a price per person gives that many people to each of their clients too. */
  agency: boolean;
  /** The most people a company may have with the plan; `null`: no maximum. */
  people: number | null;
  error: string | undefined;
  name: string;
}) {
  const t = useTranslations("billing.price.charge");
  const locale = useLocale();
  const period = usePeriodText();
  const help = useFieldHelp("price");
  const perSeat = isPerSeat(draft);
  const lifetime = draft.type === "lifetime";
  const blocked = lifetime ? t("offLifetime") : seats === "off" ? t("offSeats") : null;
  const price =
    amount === null || amount <= 0 || lifetime
      ? null
      : withPeriod(
          formatMoney(totalFor({ amount, perSeat }, PEOPLE), currency, locale),
          period({
            type: draft.type,
            interval: draft.interval,
            intervalCount: readWhole(draft.intervalCount, 1, 366) ?? 1,
            periodCount: readWhole(draft.periodCount, 1, 1200),
          }),
        );
  return (
    <div className="flex flex-col gap-2">
      <Field label={t("label")} {...help("charge", t("label"))} error={error}>
        {(control) => (
          <RadioGroup
            {...control}
            label={t("label")}
            name={name}
            value={perSeat ? "person" : "company"}
            onValueChange={(value) => {
              onChange(value === "person");
            }}
            options={[
              {
                value: "company",
                label: t("company"),
                hint: people === null ? t("companyHint") : t("companyHintMax", { max: people }),
              },
              {
                value: "person",
                label: t("person"),
                hint: blocked ?? t("personHint"),
                // A price that was per person before the seats were turned off can still be moved back
                disabled: blocked !== null,
              },
            ]}
          />
        )}
      </Field>
      {price === null ? null : (
        <p
          className="m-0 rounded-md bg-surface-2 px-3.5 py-2.5 text-sm font-semibold"
          aria-live="polite"
          data-testid="charge-example"
        >
          {perSeat || people === null || people < 2
            ? t(perSeat ? "examplePerson" : "exampleCompany", { people: PEOPLE, price })
            : t("exampleCompanyMax", { max: people, price })}
        </p>
      )}
      {perSeat && agency ? (
        <InlineAlert tone="warning">
          <span data-testid="charge-agency">{t("agency")}</span>
        </InlineAlert>
      ) : null}
    </div>
  );
}
