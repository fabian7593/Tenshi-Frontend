import { getFormatter, getLocale, getTranslations } from "next-intl/server";
import { Badge, Card, CardContent, CardHeader, CardTitle, InfoTip } from "@/components/ui";
import Link from "@/components/ui/link";
import { formatUsd } from "@/lib/i18n/currency";
import { modelName } from "@/lib/model-name";
import type { ModelMargin, PlatformMargins, UsageRow } from "../rules";
import { CELL, HEAD, NUMBER } from "./table-classes";

type Line = { key: string; model: string; cost: number; margin: ModelMargin | null };

/** The models with a rate, and the ones used in the period that have none now. */
function linesOf(used: readonly UsageRow[], margins: PlatformMargins | null): Line[] {
  const costs = new Map(used.map((row) => [row.key ?? "", row.costUsd ?? 0]));
  const known = (margins?.models ?? []).map((margin) => {
    const key = `${margin.provider}/${margin.model}`;
    return { key, model: margin.model, cost: costs.get(key) ?? 0, margin };
  });
  const keys = new Set(known.map((line) => line.key));
  const others = [...costs]
    .filter(([key]) => key !== "" && !keys.has(key))
    .map(([key, cost]) => ({ key, model: key.split("/").slice(1).join("/"), cost, margin: null }));
  // The model of the tests answers nobody: it is only a line here when something was paid for it
  return [...known, ...others]
    .filter((line) => line.cost > 0 || !line.key.startsWith("fake/"))
    .sort((a, b) => b.cost - a.cost || a.model.localeCompare(b.model));
}

/** Each model: what it cost in the period, what it leaves with its price of today, and whether it is in use or stopped. */
export async function ModelsTable({
  used,
  margins,
  minText,
}: {
  used: readonly UsageRow[];
  margins: PlatformMargins | null;
  minText: string;
}) {
  const [t, format, locale] = await Promise.all([
    getTranslations("aiUsage.platform.models"),
    getFormatter(),
    getLocale(),
  ]);
  const lines = linesOf(used, margins);
  if (lines.length === 0) return null;
  const day = (iso: string) =>
    format.dateTime(new Date(`${iso}T00:00:00Z`), { dateStyle: "medium", timeZone: "UTC" });
  const priceText = (margin: ModelMargin | null): string => {
    if (margin === null) return "";
    if (margin.local) return t("local");
    return margin.priceSince === null
      ? t("noPrice")
      : t("reviewed", { day: day(margin.priceSince) });
  };
  return (
    <Card data-testid="platform-models">
      <CardHeader>
        <CardTitle>{t("title")}</CardTitle>
        <p className="m-0 text-sm text-muted">{minText}</p>
      </CardHeader>
      <CardContent className="px-2 sm:px-3">
        <table className="w-full border-collapse text-sm">
          <caption className="sr-only">{t("title")}</caption>
          <thead>
            <tr>
              <th scope="col" className={`${HEAD} text-start`}>
                {t("model")}
              </th>
              <th scope="col" className={`${HEAD} text-end`}>
                {t("cost")}
              </th>
              {margins === null ? null : (
                <th scope="col" className={`${HEAD} text-end`}>
                  {t("margin")}
                </th>
              )}
            </tr>
          </thead>
          <tbody>
            {lines.map(({ key, model, cost, margin }) => (
              <tr key={key}>
                <th
                  scope="row"
                  className={`${CELL} text-start font-medium [overflow-wrap:anywhere]`}
                >
                  <span className="flex flex-wrap items-center gap-2">
                    <span className="flex items-center gap-1.5">
                      {modelName(model)}
                      <InfoTip
                        label={t("codeLabel", { name: modelName(model) })}
                        help={t("code", { code: model })}
                      />
                    </span>
                    {margin === null ? null : margin.blocked ? (
                      <Badge tone="danger">{t("blocked")}</Badge>
                    ) : margin.priceStale ? (
                      <Badge tone="warning">{t("stale")}</Badge>
                    ) : (
                      <Badge tone="success">{t("active")}</Badge>
                    )}
                  </span>
                  <span className="block text-[13px] font-normal text-muted">
                    {priceText(margin)}
                    {margin?.blocked === true ? (
                      <>
                        {" "}
                        <Link
                          href="/platform/credit-rates"
                          className="text-accent underline underline-offset-4"
                        >
                          {t("adjust")}
                        </Link>
                      </>
                    ) : null}
                  </span>
                </th>
                <td className={NUMBER}>{formatUsd(cost, locale)}</td>
                {margins === null ? null : (
                  <td className={NUMBER}>
                    {margin?.marginPercent == null
                      ? "—"
                      : format.number(margin.marginPercent / 100, {
                          style: "percent",
                          maximumFractionDigits: 0,
                        })}
                  </td>
                )}
              </tr>
            ))}
          </tbody>
        </table>
      </CardContent>
    </Card>
  );
}
