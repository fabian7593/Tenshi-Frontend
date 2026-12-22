"use client";

import { Plus, X } from "lucide-react";
import { useTranslations } from "next-intl";
import { Button, IconButton, Select } from "@/components/ui";
import { fieldOf, filtersOf, needsValue } from "../query-rules";
import { QUERY_MAX, type CatalogDataset, type CatalogField, type ReportFilter } from "../rules";
import { FilterValueField } from "./filter-value";

const isOneOf = (op: string) => op === "is" || op === "is_not";

/** The first filter of a field: its first operation, without a value yet (a yes or no begins with yes). */
const blankFilter = (field: CatalogField): ReportFilter => ({
  field: field.name,
  op: filtersOf(field.type)[0] ?? "is",
  value: field.type === "boolean" ? true : null,
});

/** "Only…": each condition is a field, how it compares, and its value. Every one of them must be true. */
export function FilterFields({
  dataset,
  filters,
  onChange,
}: {
  dataset: CatalogDataset;
  filters: readonly ReportFilter[];
  onChange: (filters: ReportFilter[]) => void;
}) {
  const t = useTranslations("reports.hand");
  const first = dataset.fields[0];
  const set = (index: number, filter: ReportFilter) => {
    onChange(filters.map((item, at) => (at === index ? filter : item)));
  };
  return (
    <fieldset className="m-0 flex min-w-0 flex-col gap-3 border-0 p-0" data-testid="hand-filters">
      <legend className="p-0 pb-2 text-sm font-semibold">{t("filters")}</legend>
      {filters.map((filter, index) => {
        const field = fieldOf(dataset, filter.field);
        if (field === undefined) return null;
        const label = `${t("filters")} ${String(index + 1)}`;
        return (
          <div
            key={index}
            className="flex flex-col gap-2 rounded-md border border-border p-3"
            data-testid="hand-filter"
          >
            <div className="flex min-w-0 items-center gap-1">
              <Select
                label={`${label}: ${t("filterField")}`}
                className="min-w-0 flex-1"
                value={field.name}
                onValueChange={(name) => {
                  const chosen = fieldOf(dataset, name);
                  if (chosen !== undefined) set(index, blankFilter(chosen));
                }}
                options={dataset.fields.map((item) => ({ value: item.name, label: item.label }))}
              />
              <Select
                label={`${label}: ${t("filterHow")}`}
                className="min-w-0 flex-1"
                value={filter.op}
                onValueChange={(name) => {
                  const op = filtersOf(field.type).find((item) => item === name);
                  if (op === undefined) return;
                  const several = Array.isArray(filter.value) && !isOneOf(op);
                  set(index, {
                    ...filter,
                    op,
                    value: needsValue(op) && !several ? filter.value : null,
                  });
                }}
                options={filtersOf(field.type).map((op) => ({
                  value: op,
                  label: t(field.type === "date" ? `opDate.${op}` : `op.${op}`),
                }))}
              />
              <IconButton
                label={t("remove", { name: field.label })}
                variant="ghost"
                onClick={() => {
                  onChange(filters.filter((_item, at) => at !== index));
                }}
              >
                <X aria-hidden />
              </IconButton>
            </div>
            {needsValue(filter.op) ? (
              <FilterValueField
                field={field}
                filter={filter}
                label={`${label}: ${t("filterValue")}`}
                onChange={(value) => {
                  set(index, { ...filter, value });
                }}
              />
            ) : null}
          </div>
        );
      })}
      {filters.length < QUERY_MAX.filters && first !== undefined ? (
        <div>
          <Button
            variant="ghost"
            size="sm"
            onClick={() => {
              const choice = dataset.fields.find((field) => field.type === "choice") ?? first;
              onChange([...filters, blankFilter(choice)]);
            }}
            data-testid="hand-filters-add"
          >
            <Plus aria-hidden />
            {t("addFilter")}
          </Button>
        </div>
      ) : null}
    </fieldset>
  );
}
