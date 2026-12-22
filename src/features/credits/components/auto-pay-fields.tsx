"use client";

import { useFormatter, useLocale, useTranslations } from "next-intl";
import { Field, Input, QuantityField, Select } from "@/components/ui";
import { formatMinorUnits } from "@/lib/i18n/currency";
import {
  monthlyMost,
  overageCost,
  readCount,
  type AutoPayDraft,
  type AutoPayField,
  type AutoPayIssue,
  type AutoPayView,
} from "../auto-pay";
import type { PackView } from "../rules";
import { useFieldHelp } from "./use-field-help";

/**
 * The fields of the way chosen: the pack it buys (or whose price per credit the overage pays), and then when it buys and
 * how many times a month, or how much may be used before paying. Under them, the most it may charge, written as money,
 * the way Claude shows the monthly spending limit of extra usage.
 */
export function AutoPayFields({
  draft,
  view,
  packs,
  issues,
  onChange,
}: {
  draft: AutoPayDraft;
  view: AutoPayView;
  packs: readonly PackView[];
  issues: readonly AutoPayIssue[];
  onChange: (draft: AutoPayDraft) => void;
}) {
  const t = useTranslations("credits.wallet.autoPay");
  const help = useFieldHelp("autoPay");
  const format = useFormatter();
  const locale = useLocale();
  const money = (minor: number, currency: string) =>
    formatMinorUnits(minor, currency, locale, "needed");
  const pack = packs.find((item) => String(item.id) === draft.packId) ?? null;
  const errorOf = (field: AutoPayField): string | undefined => {
    const issue = issues.find((item) => item.field === field);
    if (issue === undefined) return undefined;
    return issue.code === "max" ? t("max", { max: format.number(issue.max ?? 0) }) : t(issue.code);
  };
  const limit = readCount(draft.overageLimit);

  return (
    <div className="flex flex-col gap-4" data-testid={`auto-pay-${draft.mode}`}>
      <Field label={t("pack")} {...help("pack", t("pack"))} error={errorOf("packId")}>
        {(control) => (
          <Select
            id={control.id}
            label={t("pack")}
            value={draft.packId}
            onValueChange={(packId) => {
              onChange({ ...draft, packId });
            }}
            options={packs.map((item) => {
              const credits = format.number(item.credits);
              const price = money(item.price, item.currency);
              // A pack named after its credits ("100 credits") is not told its credits twice
              const named = item.name.includes(credits) || item.name.includes(String(item.credits));
              return {
                value: String(item.id),
                label: named
                  ? t("packOptionNamed", { name: item.name, price })
                  : t("packOption", { name: item.name, credits, price }),
              };
            })}
          />
        )}
      </Field>
      {draft.mode === "top_up" ? (
        <>
          <Field
            label={t("threshold")}
            {...help("threshold", t("threshold"))}
            hint={t("thresholdHint")}
            error={errorOf("threshold")}
          >
            {(control) => (
              <Input
                {...control}
                className="max-w-xs"
                inputMode="numeric"
                autoComplete="off"
                value={draft.threshold}
                onChange={(event) => {
                  onChange({ ...draft, threshold: event.target.value });
                }}
              />
            )}
          </Field>
          <Field label={t("times")} {...help("times", t("times"))} error={errorOf("maxPerMonth")}>
            {(control) => (
              <QuantityField
                {...control}
                value={draft.maxPerMonth}
                onValueChange={(maxPerMonth) => {
                  onChange({ ...draft, maxPerMonth });
                }}
                min={1}
                max={Math.max(1, view.topUpMax)}
                locale={locale}
                label={t("times")}
                lessLabel={t("less")}
                moreLabel={t("more")}
                className="max-w-xs"
              />
            )}
          </Field>
          {pack === null ? null : (
            <p className="m-0 text-sm font-medium" data-testid="auto-pay-most">
              {t("monthlyMost", {
                amount: money(monthlyMost(pack, draft.maxPerMonth), pack.currency),
                times: format.number(draft.maxPerMonth),
                price: money(pack.price, pack.currency),
              })}
            </p>
          )}
        </>
      ) : (
        <>
          <Field
            label={t("limit")}
            {...help("limit", t("limit"))}
            hint={t("limitHint", { max: format.number(view.overagePlanMax) })}
            error={errorOf("overageLimit")}
          >
            {(control) => (
              <Input
                {...control}
                className="max-w-xs"
                inputMode="numeric"
                autoComplete="off"
                value={draft.overageLimit}
                onChange={(event) => {
                  onChange({ ...draft, overageLimit: event.target.value });
                }}
              />
            )}
          </Field>
          {pack === null || limit === null || limit === undefined ? null : (
            <p className="m-0 text-sm font-medium" data-testid="auto-pay-most">
              {t("limitCost", { amount: money(overageCost(pack, limit), pack.currency) })}
            </p>
          )}
        </>
      )}
    </div>
  );
}
