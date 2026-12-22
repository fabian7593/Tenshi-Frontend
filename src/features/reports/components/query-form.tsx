"use client";

import { useTranslations } from "next-intl";
import { Field, Select, type SelectOption } from "@/components/ui";
import { useHelp } from "@/lib/i18n/use-help";
import {
  asCount,
  asList,
  changedQuery,
  chartsOf,
  emptyQuery,
  fieldOf,
  groupsOf,
  measuresOf,
} from "../query-rules";
import { QUERY_MAX, type CatalogDataset, type ReportCatalog, type ReportQuery } from "../rules";
import { useReportTexts } from "../use-report-texts";
import { FilterFields } from "./filter-fields";
import { PeriodFields } from "./period-fields";
import { PickList } from "./pick-list";

const LIMITS = [5, 10, 20, 50];
const AUTO = "auto";

/**
 * P23, "Change it by hand": the same query the AI writes, with a list for each part. Everything comes from the catalog of
 * this person, so what is chosen here can always be asked.
 */
export function QueryForm({
  catalog,
  dataset,
  query,
  onChange,
}: {
  catalog: ReportCatalog;
  dataset: CatalogDataset;
  query: ReportQuery;
  onChange: (query: ReportQuery) => void;
}) {
  const t = useTranslations("reports.hand");
  const shape = useTranslations("reports.shape");
  const texts = useReportTexts();
  const help = useHelp("reports.help");
  const list = query.columns.length > 0;
  const change = (part: Partial<ReportQuery>) => {
    onChange(changedQuery(query, part));
  };
  const partText = (name: string): string =>
    list
      ? (fieldOf(dataset, name)?.label ?? name)
      : query.groups.includes(name)
        ? texts.groupText(dataset, name)
        : texts.measureText(dataset, name);
  const orders: SelectOption[] = [...query.measures, ...query.groups, ...query.columns].flatMap(
    (name) =>
      (["desc", "asc"] as const).map((dir) => ({
        value: `${dir} ${name}`,
        label: t(`order.${dir}`, { name: partText(name) }),
      })),
  );
  const several = list || query.groups.length > 0;
  const shapes = chartsOf(query);
  const limits = [...new Set([...LIMITS, ...(query.limit === null ? [] : [query.limit])])].sort(
    (a, b) => a - b,
  );
  return (
    <div className="grid gap-4 sm:grid-cols-2" data-testid="query-form">
      <Field label={t("dataset")} {...help("dataset", t("dataset"))}>
        {(control) => (
          <Select
            id={control.id}
            label={t("dataset")}
            value={dataset.name}
            onValueChange={(name) => {
              onChange({
                ...emptyQuery(name),
                period: query.period,
                from: query.from,
                to: query.to,
              });
            }}
            options={catalog.datasets.map((item) => ({ value: item.name, label: item.label }))}
          />
        )}
      </Field>
      <Field label={t("show")} {...help("show", t("show"))}>
        {(control) => (
          <Select
            id={control.id}
            label={t("show")}
            value={list ? "list" : "count"}
            onValueChange={(value) => {
              onChange(value === "list" ? asList(query, dataset) : asCount(query));
            }}
            options={[
              { value: "count", label: t("showCount") },
              { value: "list", label: t("showList") },
            ]}
          />
        )}
      </Field>
      {list ? (
        <PickList
          testId="hand-columns"
          label={t("columns")}
          about={help("columns", t("columns"))}
          addLabel={t("addColumn")}
          values={query.columns}
          options={dataset.fields.map((field) => ({ value: field.name, label: field.label }))}
          min={1}
          max={QUERY_MAX.columns}
          onChange={(columns) => {
            change({ columns });
          }}
        />
      ) : (
        <>
          <PickList
            testId="hand-measures"
            label={t("measures")}
            about={help("measures", t("measures"))}
            addLabel={t("addMeasure")}
            values={query.measures}
            options={measuresOf(dataset).map((name) => ({
              value: name,
              label: texts.measureText(dataset, name),
            }))}
            min={1}
            max={QUERY_MAX.measures}
            onChange={(measures) => {
              change({ measures });
            }}
          />
          <PickList
            testId="hand-groups"
            label={t("groups")}
            about={help("groups", t("groups"))}
            addLabel={t("addGroup")}
            values={query.groups}
            options={groupsOf(dataset).map((name) => ({
              value: name,
              label: texts.groupText(dataset, name),
            }))}
            max={QUERY_MAX.groups}
            onChange={(groups) => {
              change({ groups });
            }}
          />
        </>
      )}
      <div className="sm:col-span-2">
        <FilterFields
          dataset={dataset}
          filters={query.filters}
          onChange={(filters) => {
            change({ filters });
          }}
        />
      </div>
      <PeriodFields
        label={t("period")}
        value={{ period: query.period, from: query.from, to: query.to }}
        onChange={(chosen) => {
          if (chosen !== null) change(chosen);
        }}
      />
      {shapes.length > 1 ? (
        <Field label={t("shape")} {...help("shape", t("shape"))}>
          {(control) => (
            <Select
              id={control.id}
              label={t("shape")}
              value={query.chart}
              onValueChange={(name) => {
                const chart = shapes.find((item) => item === name);
                if (chart !== undefined) change({ chart });
              }}
              options={shapes.map((name) => ({ value: name, label: shape(name) }))}
            />
          )}
        </Field>
      ) : null}
      {several ? (
        <>
          <Field label={t("orderLabel")} {...help("order", t("orderLabel"))}>
            {(control) => (
              <Select
                id={control.id}
                label={t("orderLabel")}
                value={query.order === null ? AUTO : `${query.order.dir} ${query.order.by}`}
                onValueChange={(value) => {
                  const [dir, by] = value.split(" ");
                  change({
                    order: by === undefined ? null : { by, dir: dir === "asc" ? "asc" : "desc" },
                  });
                }}
                options={[{ value: AUTO, label: t("order.auto") }, ...orders]}
              />
            )}
          </Field>
          <Field label={t("limit")} {...help("limit", t("limit"))}>
            {(control) => (
              <Select
                id={control.id}
                label={t("limit")}
                value={query.limit === null ? AUTO : String(query.limit)}
                onValueChange={(value) => {
                  change({ limit: value === AUTO ? null : Number(value) });
                }}
                options={[
                  { value: AUTO, label: t("limitAll") },
                  ...limits.map((count) => ({
                    value: String(count),
                    label: t("limitFirst", { count }),
                  })),
                ]}
              />
            )}
          </Field>
        </>
      ) : null}
    </div>
  );
}
