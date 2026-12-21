"use client";

import { useTranslations } from "next-intl";
import { CurrencySelect, Field, Input, RadioGroup, Select } from "@/components/ui";
import type { ApiIssue } from "@/lib/api-error";
import { useErrorText } from "@/lib/api-error/use-error-text";
import { DISCOUNT_TYPES, DURATIONS, type CouponDraft, type Duration } from "../coupon-admin-rules";
import { DEFAULT_CURRENCY } from "../money";
import { useFieldHelp } from "./use-field-help";

/**
 * What a coupon takes off: the type, the percent or the amount with its currency, and for how many charges. They are
 * typed only while the coupon is new; afterwards they are shown and cannot change (`fixed`), so a change never rewrites
 * the discount of a charge that already happened.
 */
export function CouponDiscountFields({
  draft,
  onChange,
  issues,
  fixed,
}: {
  draft: CouponDraft;
  onChange: (next: CouponDraft) => void;
  issues: readonly ApiIssue[];
  fixed: boolean;
}) {
  const t = useTranslations("billing.platformCoupons.editor.discount");
  const types = useTranslations("billing.platformCoupons.types");
  const durations = useTranslations("billing.platformCoupons.durations");
  const errors = useErrorText();
  const help = useFieldHelp("coupon");
  const tc = useTranslations("billing.currencyPicker");
  const creating = !fixed;
  const set = <K extends keyof CouponDraft>(key: K, value: CouponDraft[K]) => {
    onChange({ ...draft, [key]: value });
  };
  const issueOf = (field: string) => issues.find((item) => item.field === field);
  const errorOf = (field: string, label: string) => {
    const found = issueOf(field);
    return found === undefined ? undefined : errors.issueText(found, label);
  };
  return (
    <>
      <Field label={t("type")} {...help("type", t("type"))}>
        {(control) => (
          <RadioGroup
            {...control}
            label={t("type")}
            value={draft.discountType}
            disabled={fixed}
            orientation="horizontal"
            onValueChange={(value) => {
              set("discountType", value === "amount" ? "amount" : "percent");
            }}
            options={DISCOUNT_TYPES.map((value) => ({ value, label: types(value) }))}
          />
        )}
      </Field>
      {draft.discountType === "percent" ? (
        <Field
          label={t("percent")}
          {...help("percent", t("percent"))}
          required={creating}
          hint={t("percentHint")}
          error={errorOf("percent_off", t("percent"))}
        >
          {(control) => (
            <Input
              {...control}
              inputMode="numeric"
              autoComplete="off"
              value={draft.percentOff}
              disabled={fixed}
              invalid={issueOf("percent_off") !== undefined}
              onChange={(event) => {
                set("percentOff", event.target.value);
              }}
            />
          )}
        </Field>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2">
          <Field
            label={t("amount")}
            {...help("amount", t("amount"))}
            required={creating}
            error={errorOf("amount_off", t("amount"))}
          >
            {(control) => (
              <Input
                {...control}
                inputMode="decimal"
                autoComplete="off"
                value={draft.amountOff}
                disabled={fixed}
                invalid={issueOf("amount_off") !== undefined}
                onChange={(event) => {
                  set("amountOff", event.target.value);
                }}
              />
            )}
          </Field>
          <Field
            label={t("currency")}
            {...help("currency", t("currency"))}
            required={creating}
            hint={t("currencyHint")}
            error={errorOf("currency", t("currency"))}
          >
            {(control) => (
              <CurrencySelect
                {...control}
                label={t("currency")}
                value={draft.currency}
                first={[DEFAULT_CURRENCY]}
                searchPlaceholder={tc("search")}
                emptyText={tc("none")}
                disabled={fixed}
                onValueChange={(value) => {
                  set("currency", value);
                }}
              />
            )}
          </Field>
        </div>
      )}
      <Field label={t("duration")} {...help("duration", t("duration"))} hint={t("durationHint")}>
        {(control) => (
          <Select
            id={control.id}
            label={t("duration")}
            value={draft.duration}
            disabled={fixed}
            onValueChange={(value) => {
              set("duration", DURATIONS.find((item) => item === value) ?? "once");
            }}
            options={DURATIONS.map((value: Duration) => ({ value, label: durations(value) }))}
          />
        )}
      </Field>
      {draft.duration === "repeating" ? (
        <Field
          label={t("periods")}
          {...help("periods", t("periods"))}
          required={creating}
          error={errorOf("duration_periods", t("periods"))}
        >
          {(control) => (
            <Input
              {...control}
              inputMode="numeric"
              autoComplete="off"
              value={draft.periods}
              disabled={fixed}
              invalid={issueOf("duration_periods") !== undefined}
              onChange={(event) => {
                set("periods", event.target.value);
              }}
            />
          )}
        </Field>
      ) : null}
    </>
  );
}
