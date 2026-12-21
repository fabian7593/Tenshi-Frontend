"use client";

import { useLocale, useTranslations } from "next-intl";
import { useState } from "react";
import { DatePicker, Field, NumberField, Select } from "@/components/ui";
import { useHelp } from "@/lib/i18n/use-help";
import {
  REPORT_PERIODS,
  ROLLING_MAX,
  ROLLING_UNITS,
  rollingOf,
  rollingPeriod,
  type BoardPeriod,
} from "../rules";

const EACH = "each";
/** "The last…": the person writes how many of what. */
const ROLLING = "rolling";
const FIRST = { count: 3, unit: "months" } as const;
const listed = (period: string) => REPORT_PERIODS.find((name) => name === period);

/**
 * A period: one of the list, the last days, weeks, months or years that the person writes, or between two days. With [each]
 * the first choice is "As each chart says" (the period of a whole dashboard), which is null.
 */
export function PeriodFields({
  label,
  value,
  each = false,
  onChange,
}: {
  label: string;
  value: BoardPeriod | null;
  each?: boolean;
  onChange: (value: BoardPeriod | null) => void;
}) {
  const t = useTranslations("reports.period");
  const help = useHelp("reports.help");
  const locale = useLocale();
  // "The last 7 days" is in the list too: while the number is being written the fields stay
  const [writing, setWriting] = useState(false);
  const rolling = value === null ? null : rollingOf(value.period);
  const free =
    value !== null && rolling !== null && (writing || listed(value.period) === undefined);
  const look = (count: number, unit: (typeof ROLLING_UNITS)[number]) => {
    const period = rollingPeriod(count, unit);
    if (period !== value?.period) onChange({ period, from: null, to: null });
  };
  return (
    <>
      <Field label={label} {...help(each ? "period" : "time", label)}>
        {(control) => (
          <Select
            id={control.id}
            label={label}
            value={free ? ROLLING : (value?.period ?? EACH)}
            onValueChange={(name) => {
              setWriting(name === ROLLING);
              if (name === ROLLING) {
                const { count, unit } = rolling ?? FIRST;
                look(count, unit);
                return;
              }
              const period = listed(name);
              onChange(period === undefined ? null : { period, from: null, to: null });
            }}
            options={[
              ...(each ? [{ value: EACH, label: t("each") }] : []),
              // First the two where the person says the time: below a long list nobody finds them
              { value: ROLLING, label: t("rolling") },
              { value: "custom", label: t("custom") },
              ...REPORT_PERIODS.filter((name) => name !== "custom").map((name) => ({
                value: name,
                label: t(name),
              })),
            ]}
          />
        )}
      </Field>
      {free ? (
        <>
          <Field label={t("countLabel")} hint={t("countHint")} {...help("count", t("countLabel"))}>
            {(control) => (
              <NumberField
                {...control}
                locale={locale}
                value={rolling.count}
                min={1}
                max={ROLLING_MAX[rolling.unit]}
                maxFractionDigits={0}
                onValueChange={(count) => {
                  if (count !== null) look(count, rolling.unit);
                }}
              />
            )}
          </Field>
          <Field label={t("unitLabel")} {...help("unit", t("unitLabel"))}>
            {(control) => (
              <Select
                id={control.id}
                label={t("unitLabel")}
                value={rolling.unit}
                onValueChange={(name) => {
                  const unit = ROLLING_UNITS.find((item) => item === name);
                  if (unit !== undefined) look(rolling.count, unit);
                }}
                options={ROLLING_UNITS.map((name) => ({ value: name, label: t(`unit.${name}`) }))}
              />
            )}
          </Field>
        </>
      ) : null}
      {value?.period === "custom"
        ? (["from", "to"] as const).map((end) => (
            <Field key={end} label={t(`${end}Label`)} {...help(end, t(`${end}Label`))}>
              {(control) => (
                <DatePicker
                  id={control.id}
                  value={value[end] ?? ""}
                  onValueChange={(day) => {
                    onChange({ ...value, [end]: day === "" ? null : day });
                  }}
                  data-testid={`period-${end}`}
                />
              )}
            </Field>
          ))
        : null}
    </>
  );
}
