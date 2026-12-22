"use client";

import { useFormatter, useLocale, useTranslations } from "next-intl";
import { currencyDecimals, formatMinorUnits } from "@/lib/i18n/currency";
import { groupParts, measureParts, valuesOf } from "./query-rules";
import {
  DAY,
  REPORT_GRAINS,
  REPORT_OPERATIONS,
  type CatalogDataset,
  type ReportColumn,
  type ReportFilter,
  type ReportQuery,
  type ReportResult,
  type ReportValue,
} from "./rules";

/** The conditions written in the line of a query; more of them are only counted. */
const MAX_WRITTEN = 2;

const isOneOf = <T extends string>(list: readonly T[], value: string | null): value is T =>
  (list as readonly (string | null)[]).includes(value);

/**
 * An answer of the reports in the words and the formats of the person: the titles of its columns, its values, its days and
 * its query in one line. The labels of the data come from the backend in their language; the rest is written here.
 */
export function useReportTexts() {
  const t = useTranslations("reports");
  const format = useFormatter();
  const locale = useLocale();

  const operationText = (operation: string, label: string): string =>
    isOneOf(REPORT_OPERATIONS, operation) ? t(`operation.${operation}`, { field: label }) : label;

  const columnTitle = (column: ReportColumn): string => {
    if (column.role === "currency") return t("currency");
    if (column.operation === "count") return t("count");
    return column.operation === null
      ? (column.label ?? column.key)
      : operationText(column.operation, column.label ?? "");
  };

  /** A day, a month or a year as they are written. */
  const dayText = (value: string, long = false): string => {
    if (/^\d{4}$/.test(value)) return value;
    const month = /^\d{4}-\d{2}$/.test(value);
    const date = new Date(`${value}${month ? "-01" : ""}T00:00:00Z`);
    if (Number.isNaN(date.getTime())) return value;
    return format.dateTime(date, {
      timeZone: "UTC",
      month: "short",
      ...(month ? { year: "numeric" } : { day: "numeric", ...(long ? { year: "numeric" } : {}) }),
    });
  };

  const valueText = (
    result: Pick<ReportResult, "columns" | "zone">,
    row: readonly ReportValue[],
    index: number,
  ): string => {
    const column = result.columns[index];
    const value = row[index] ?? null;
    if (column === undefined) return "";
    if (value === null || value === "") return column.role === "measure" ? "—" : t("none");
    if (typeof value === "boolean") return value ? t("yes") : t("no");
    if (column.type === "money") {
      const at = result.columns.findIndex((item) => item.role === "currency");
      return formatMinorUnits(Number(value), String(row[at] ?? "USD"), locale, "needed");
    }
    if (typeof value === "number") return format.number(value, { maximumFractionDigits: 2 });
    if (column.type !== "date") return value;
    if (column.grain !== null || DAY.test(value)) return dayText(value, column.grain === null);
    const date = new Date(value);
    return Number.isNaN(date.getTime())
      ? value
      : format.dateTime(date, { dateStyle: "medium", timeStyle: "short", timeZone: result.zone });
  };

  /** The numbers of an axis: whole under a million, short over it; an amount, in the units of its currency. */
  const axisText = (top: number, currency: string | null) => {
    const units = currency === null ? 1 : 10 ** currencyDecimals(currency);
    const big = top / units >= 1_000_000;
    return (value: number) =>
      format.number(
        value / units,
        big ? { notation: "compact", maximumFractionDigits: 1 } : { maximumFractionDigits: 2 },
      );
  };

  /** The days of the answer: "Dec 1, 2026 – Dec 15, 2026", "Until Dec 15, 2026" or "Since the beginning". */
  const rangeText = ({ from, to }: ReportResult["range"]): string => {
    if (from === null && to === null) return t("period.all");
    if (from === null) return t("range.until", { day: dayText(to ?? "", true) });
    if (to === null) return t("range.since", { day: dayText(from, true) });
    return from === to ? dayText(from, true) : `${dayText(from, true)} – ${dayText(to, true)}`;
  };

  const measureText = (dataset: CatalogDataset, measure: string): string => {
    const { operation, field } = measureParts(measure);
    if (field === null) return t("count");
    const label = dataset.fields.find((item) => item.name === field)?.label ?? field;
    return operationText(operation, label);
  };
  const groupText = (dataset: CatalogDataset, group: string): string => {
    const { field, grain } = groupParts(group);
    const label = dataset.fields.find((item) => item.name === field)?.label ?? field;
    return isOneOf(REPORT_GRAINS, grain) ? t(`grain.${grain}`, { field: label }) : label;
  };

  /** What an answer is called when nobody gave it a name: "Credits, by Person". */
  const answerTitle = (result: ReportResult): string => {
    const measures = result.columns.filter((column) => column.role === "measure");
    const what = measures
      .map((column) => (column.operation === "count" ? result.dataset.label : columnTitle(column)))
      .join(", ");
    const by = result.columns
      .filter((column) => column.role === "group")
      .map((column) => column.label ?? column.key)
      .join(", ");
    if (measures.length === 0) return result.dataset.label;
    return by === "" ? what : t("by", { what, by });
  };

  /** A condition as a person says it: "Status is Active", "Joined is after Dec 1, 2026". */
  const filterText = (
    dataset: CatalogDataset,
    { field: name, op, value }: ReportFilter,
  ): string => {
    const field = dataset.fields.find((item) => item.name === name);
    const words = valuesOf(value).map((one) => {
      if (one === "true" || one === "false") return t(one === "true" ? "yes" : "no");
      if (field?.type === "date") return dayText(one, true);
      return field?.choices?.find((choice) => choice.value === one)?.label ?? one;
    });
    return [
      field?.label ?? name,
      t(field?.type === "date" ? `hand.opDate.${op}` : `hand.op.${op}`),
      ...(words.length === 0 ? [] : [words.join(", ")]),
    ].join(" ");
  };

  /** The query of an answer in one line: what it counts, by what, and its conditions (how many, when they are a lot). */
  const queryLine = (query: ReportQuery, dataset: CatalogDataset): string => {
    const what =
      query.columns.length > 0
        ? t("rows")
        : query.measures.map((measure) => measureText(dataset, measure)).join(", ");
    const by = query.groups.map((group) => groupText(dataset, group)).join(", ");
    return [
      dataset.label,
      by === "" ? what : t("by", { what, by }),
      ...(query.filters.length > MAX_WRITTEN
        ? [t("filterCount", { count: query.filters.length })]
        : query.filters.map((filter) => filterText(dataset, filter))),
    ].join(" · ");
  };

  return {
    columnTitle,
    valueText,
    dayText,
    axisText,
    rangeText,
    measureText,
    groupText,
    answerTitle,
    queryLine,
  };
}
