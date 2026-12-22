"use client";

import { Plus, X } from "lucide-react";
import { useTranslations } from "next-intl";
import { Button, IconButton, InfoTip, Select, type SelectOption } from "@/components/ui";
import type { FieldHelp } from "@/lib/i18n/use-help";

/** Several things of a closed list, one under the other: change one, take it away, add another (up to [max]). */
export function PickList({
  label,
  about,
  values,
  options,
  min = 0,
  max,
  addLabel,
  onChange,
  testId,
}: {
  label: string;
  /** What its (i) says. */
  about: FieldHelp;
  values: readonly string[];
  options: readonly SelectOption[];
  min?: number;
  max: number;
  addLabel: string;
  onChange: (values: string[]) => void;
  testId: string;
}) {
  const t = useTranslations("reports.hand");
  const free = options.filter((option) => !values.includes(option.value));
  const nameOf = (value: string) =>
    options.find((option) => option.value === value)?.label ?? value;
  const next = free[0];
  return (
    <fieldset className="m-0 flex min-w-0 flex-col gap-2 border-0 p-0" data-testid={testId}>
      <legend className="p-0 pb-2 text-sm font-semibold">
        <span className="flex items-center gap-1.5">
          {label}
          <InfoTip
            label={about.helpLabel}
            help={about.help}
            example={about.example}
            exampleLabel={about.exampleLabel}
          />
        </span>
      </legend>
      {values.map((value, index) => (
        <div key={value} className="flex min-w-0 items-center gap-1">
          <Select
            label={values.length > 1 ? `${label} ${String(index + 1)}` : label}
            className="min-w-0 flex-1"
            value={value}
            onValueChange={(chosen) => {
              onChange(values.map((item, at) => (at === index ? chosen : item)));
            }}
            options={options.filter(
              (option) => option.value === value || !values.includes(option.value),
            )}
          />
          {values.length > min ? (
            <IconButton
              label={t("remove", { name: nameOf(value) })}
              variant="ghost"
              onClick={() => {
                onChange(values.filter((_item, at) => at !== index));
              }}
            >
              <X aria-hidden />
            </IconButton>
          ) : null}
        </div>
      ))}
      {values.length < max && next !== undefined ? (
        <div>
          <Button
            variant="ghost"
            size="sm"
            onClick={() => {
              onChange([...values, next.value]);
            }}
            data-testid={`${testId}-add`}
          >
            <Plus aria-hidden />
            {addLabel}
          </Button>
        </div>
      ) : null}
    </fieldset>
  );
}
