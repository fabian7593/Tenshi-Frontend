"use client";

import { useTranslations } from "next-intl";
import { Checkbox, Chips, Combobox, DatePicker, Input, Select } from "@/components/ui";
import { valuesOf } from "../query-rules";
import type { CatalogField, ReportFilter } from "../rules";

/** How many choices are read at a glance as boxes; more are searched. */
const FEW = 12;

/** The value of a condition, as its field asks for it: boxes, a list to search, yes or no, a day, a number or words. */
export function FilterValueField({
  field,
  filter,
  label,
  onChange,
}: {
  field: CatalogField;
  filter: ReportFilter;
  label: string;
  onChange: (value: ReportFilter["value"]) => void;
}) {
  const t = useTranslations("reports");
  const values = valuesOf(filter.value);
  const text = values.join(", ");
  const choices = field.choices ?? [];
  // A long list (the countries) is searched, not read: each one picked stays above the box
  if (field.type === "choice" && choices.length > FEW) {
    const picked = choices.filter((choice) => values.includes(choice.value));
    return (
      <div className="flex flex-col gap-2">
        {picked.length === 0 ? null : (
          <Chips
            items={picked.map((choice) => choice.label)}
            removeLabel={(name) => t("hand.remove", { name })}
            onRemove={(name) => {
              onChange(picked.filter((item) => item.label !== name).map((item) => item.value));
            }}
          />
        )}
        <Combobox
          label={label}
          value=""
          options={choices.filter((choice) => !values.includes(choice.value))}
          placeholder={t("hand.pick")}
          searchPlaceholder={t("hand.search")}
          emptyText={t("hand.noMatch")}
          onValueChange={(value) => {
            onChange([...picked.map((item) => item.value), value]);
          }}
        />
      </div>
    );
  }
  if (field.type === "choice")
    return (
      <div role="group" aria-label={label} className="flex flex-wrap gap-x-5">
        {choices.map((choice) => (
          <Checkbox
            key={choice.value}
            label={choice.label}
            checked={values.includes(choice.value)}
            onChange={(event) => {
              const others = values.filter((value) => value !== choice.value);
              onChange(event.target.checked ? [...others, choice.value] : others);
            }}
          />
        ))}
      </div>
    );
  if (field.type === "boolean")
    return (
      <Select
        label={label}
        value={filter.value === false ? "no" : "yes"}
        onValueChange={(value) => {
          onChange(value === "yes");
        }}
        options={[
          { value: "yes", label: t("yes") },
          { value: "no", label: t("no") },
        ]}
      />
    );
  if (field.type === "date")
    return (
      <DatePicker
        aria-label={label}
        value={text.slice(0, 10)}
        onValueChange={(day) => {
          onChange(day === "" ? null : day);
        }}
      />
    );
  const numeric = field.type === "number" || field.type === "money";
  return (
    <Input
      aria-label={label}
      type={numeric ? "number" : "text"}
      {...(numeric ? { step: "any" } : { maxLength: 200 })}
      placeholder={t("hand.filterValue")}
      value={text}
      onChange={(event) => {
        const typed = event.target.value;
        if (typed === "") onChange(null);
        else onChange(numeric ? Number(typed) : typed);
      }}
      data-testid="hand-filter-value"
    />
  );
}
