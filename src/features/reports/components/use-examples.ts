"use client";

import { useTranslations } from "next-intl";
import type { CatalogDataset } from "../rules";

/** Questions this person may ask, by what their catalog has (the ones a model answers well). */
const EXAMPLES = [
  "members",
  "invitations",
  "ai_usage",
  "payments",
  "companies",
  "accounts",
  "subscriptions",
  "payments_all",
  "ai_usage_all",
  "activity",
] as const;

export function useExamples(datasets: readonly CatalogDataset[], most = 4): string[] {
  const t = useTranslations("reports.examples");
  return datasets
    .map((dataset) => {
      const known = EXAMPLES.find((name) => name === dataset.name);
      return known === undefined ? t("other", { label: dataset.label }) : t(known);
    })
    .slice(0, most);
}
