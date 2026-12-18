import { getFormatter, getLocale, getTranslations } from "next-intl/server";
import { Card, CardContent, CardHeader, CardTitle, InfoTip } from "@/components/ui";
import { formatUsd } from "@/lib/i18n/currency";
import { marginOf, type UsageRow } from "../rules";
import { CELL, HEAD, NUMBER } from "./table-classes";

/** What each customer spent, what it cost and what is left, the biggest first. */
export async function CustomersTable({
  rows,
  companies,
  price,
  credits,
}: {
  rows: readonly UsageRow[];
  /** The customers are companies; otherwise, each person. */
  companies: boolean;
  price: number | null;
  credits: boolean;
}) {
  const [t, format, locale] = await Promise.all([
    getTranslations("aiUsage.platform.customers"),
    getFormatter(),
    getLocale(),
  ]);
  const title = t(companies ? "titleCompanies" : "titlePeople");
  return (
    <Card data-testid="platform-customers">
      <CardHeader>
        <CardTitle>{title}</CardTitle>
        <p className="m-0 text-sm text-muted">{t("hint")}</p>
      </CardHeader>
      <CardContent className="px-2 sm:px-3">
        <table className="w-full border-collapse text-sm">
          <caption className="sr-only">{title}</caption>
          <thead>
            <tr>
              <th scope="col" className={`${HEAD} text-start`}>
                {t(companies ? "company" : "person")}
              </th>
              <th scope="col" className={`${HEAD} text-end`}>
                {t(credits ? "credits" : "tokens")}
              </th>
              <th scope="col" className={`${HEAD} text-end`}>
                {t("cost")}
              </th>
              {credits ? (
                <th scope="col" className={`${HEAD} text-end`}>
                  {t("margin")}
                </th>
              ) : null}
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => {
              const { percent } = marginOf(row, price);
              return (
                <tr key={row.key ?? ""}>
                  <th
                    scope="row"
                    className={`${CELL} text-start font-medium [overflow-wrap:anywhere]`}
                  >
                    {row.key === null ? t("app") : (row.label ?? t("gone"))}
                  </th>
                  <td className={NUMBER}>
                    {/* 3.2.5: the app itself pays nothing; it shows what its use would cost */}
                    {row.key === null && credits && typeof row.creditsEquivalent === "number" ? (
                      <span
                        className="inline-flex items-center justify-end gap-1"
                        data-testid="platform-app-equivalent"
                      >
                        {t("equivalent", { credits: format.number(row.creditsEquivalent) })}
                        <InfoTip label={t("equivalentAbout")} help={t("equivalentHelp")} />
                      </span>
                    ) : (
                      format.number(credits ? row.credits : row.tokens)
                    )}
                  </td>
                  <td className={NUMBER}>{formatUsd(row.costUsd ?? 0, locale)}</td>
                  {credits ? (
                    <td
                      className={`${NUMBER} ${percent !== null && percent < 0 ? "text-danger" : ""}`}
                    >
                      {percent === null
                        ? "—"
                        : format.number(percent / 100, {
                            style: "percent",
                            maximumFractionDigits: 0,
                          })}
                    </td>
                  ) : null}
                </tr>
              );
            })}
          </tbody>
        </table>
      </CardContent>
    </Card>
  );
}
