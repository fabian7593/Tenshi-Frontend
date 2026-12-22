"use client";

import { useLocale, useTranslations } from "next-intl";
import { Field, Input, RadioGroup, Select } from "@/components/ui";
import type { ApiIssue } from "@/lib/api-error";
import { useErrorText } from "@/lib/api-error/use-error-text";
import { currencyName } from "@/lib/i18n/currency";
import { decimalSeparator, formatMoney, minorDigits, toMinorUnits } from "../money";
import { isPerSeat, type PriceDraft } from "../plan-draft";
import { INTERVALS, PRICE_TYPES, type PriceType } from "../plan-rules";
import { ChargeField, type SeatPricing } from "./charge-field";
import { useFieldHelp } from "./use-field-help";

/**
 * The fields of one price: its type (with a line that says what each one is), the amount in decimals, how often it
 * renews, whether it is charged per company or per person, and the free trial. The same fields serve the first price of a new plan and the dialog of a plan that exists.
 * The amount shows what it will be stored as, so the person sees the conversion before it happens.
 */
export function PriceFields({
  draft,
  onChange,
  issues,
  currency,
  seats,
  agency,
  people,
  idPrefix,
}: {
  draft: PriceDraft;
  onChange: (next: PriceDraft) => void;
  issues: readonly ApiIssue[];
  currency: string;
  seats: SeatPricing;
  /** The limits of the plan say it is for agencies. */
  agency: boolean;
  /** The most people a company may have with the plan; `null`: no maximum. */
  people: number | null;
  /** Keeps the fields of two forms on one page apart. */
  idPrefix: string;
}) {
  const t = useTranslations("billing.price");
  const errors = useErrorText();
  const help = useFieldHelp("price");
  const locale = useLocale();
  const set = <K extends keyof PriceDraft>(key: K, value: PriceDraft[K]) => {
    onChange({ ...draft, [key]: value });
  };
  const issueOf = (field: string) => issues.find((item) => item.field === field);
  const errorOf = (field: string, label: string) => {
    const found = issueOf(field);
    return found === undefined ? undefined : errors.issueText(found, label);
  };
  const minor = toMinorUnits(draft.amount, decimalSeparator(locale), minorDigits(currency));
  const renews = draft.type !== "lifetime";
  const amountLabel = isPerSeat(draft) ? t("amountPerson") : t("amount");

  return (
    <div className="flex flex-col gap-4" data-testid={`${idPrefix}-fields`}>
      <Field label={t("type")} {...help("type", t("type"))}>
        {(control) => (
          <RadioGroup
            {...control}
            label={t("type")}
            name={`${idPrefix}-type`}
            value={draft.type}
            onValueChange={(value) => {
              set("type", value as PriceType);
            }}
            options={PRICE_TYPES.map((value) => ({
              value,
              label: t(`types.${value}.name`),
              hint: t(`types.${value}.hint`),
            }))}
          />
        )}
      </Field>
      <Field
        label={amountLabel}
        {...help("amount", amountLabel)}
        required
        hint={
          minor !== null && minor > 0
            ? t("amountPreview", { amount: formatMoney(minor, currency, locale) })
            : t("amountHint", { currency: currencyName(currency, locale) })
        }
        error={errorOf("amount", amountLabel)}
      >
        {(control) => (
          <Input
            {...control}
            name={`${idPrefix}-amount`}
            inputMode="decimal"
            autoComplete="off"
            placeholder="9.99"
            value={draft.amount}
            invalid={issueOf("amount") !== undefined}
            onChange={(event) => {
              set("amount", event.target.value);
            }}
          />
        )}
      </Field>
      {renews ? (
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label={t("interval")} {...help("interval", t("interval"))}>
            {(control) => (
              <Select
                id={control.id}
                label={t("interval")}
                name={`${idPrefix}-interval`}
                value={draft.interval}
                onValueChange={(value) => {
                  set("interval", value as PriceDraft["interval"]);
                }}
                options={INTERVALS.map((value) => ({ value, label: t(`intervals.${value}`) }))}
              />
            )}
          </Field>
          <Field
            label={t("every")}
            {...help("every", t("every"))}
            error={errorOf("interval_count", t("every"))}
          >
            {(control) => (
              <Input
                {...control}
                name={`${idPrefix}-every`}
                inputMode="numeric"
                value={draft.intervalCount}
                invalid={issueOf("interval_count") !== undefined}
                onChange={(event) => {
                  set("intervalCount", event.target.value);
                }}
              />
            )}
          </Field>
        </div>
      ) : null}
      {draft.type === "prepaid" ? (
        <Field
          label={t("periods")}
          {...help("periods", t("periods"))}
          hint={t("periodsHint")}
          error={errorOf("period_count", t("periods"))}
        >
          {(control) => (
            <Input
              {...control}
              name={`${idPrefix}-periods`}
              inputMode="numeric"
              value={draft.periodCount}
              invalid={issueOf("period_count") !== undefined}
              onChange={(event) => {
                set("periodCount", event.target.value);
              }}
            />
          )}
        </Field>
      ) : null}
      {seats === "none" ? null : (
        <ChargeField
          draft={draft}
          onChange={(perSeat) => {
            set("perSeat", perSeat);
          }}
          amount={minor}
          currency={currency}
          seats={seats}
          agency={agency}
          people={people}
          error={errorOf("per_seat", t("charge.label"))}
          name={`${idPrefix}-charge`}
        />
      )}
      {draft.type === "recurring" ? (
        <Field
          label={t("trial")}
          {...help("trial", t("trial"))}
          hint={t("trialHint")}
          error={errorOf("trial_days", t("trial"))}
        >
          {(control) => (
            <Input
              {...control}
              name={`${idPrefix}-trial`}
              inputMode="numeric"
              value={draft.trialDays}
              invalid={issueOf("trial_days") !== undefined}
              onChange={(event) => {
                set("trialDays", event.target.value);
              }}
            />
          )}
        </Field>
      ) : null}
    </div>
  );
}
