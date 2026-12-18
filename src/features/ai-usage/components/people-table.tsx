import { getFormatter, getTranslations } from "next-intl/server";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui";
import Link from "@/components/ui/link";
import { usageHref, type UsageQuery, type UsageRow } from "../rules";
import { CELL, HEAD, NUMBER } from "./table-classes";

/** Who used the AI, the biggest first. The name opens the same page with only that person. */
export async function PeopleTable({
  base,
  query,
  rows,
  credits,
}: {
  base: string;
  query: UsageQuery;
  rows: readonly UsageRow[];
  credits: boolean;
}) {
  const [t, format] = await Promise.all([getTranslations("aiUsage.people"), getFormatter()]);
  return (
    <Card data-testid="usage-people">
      <CardHeader>
        <CardTitle>{t("title")}</CardTitle>
        <p className="m-0 text-sm text-muted">{t("hint")}</p>
      </CardHeader>
      <CardContent className="px-2 sm:px-3">
        <table className="w-full border-collapse text-sm">
          <caption className="sr-only">{t("title")}</caption>
          <thead>
            <tr>
              <th scope="col" className={`${HEAD} text-start`}>
                {t("person")}
              </th>
              {credits ? (
                <th scope="col" className={`${HEAD} text-end`}>
                  {t("credits")}
                </th>
              ) : null}
              <th scope="col" className={`${HEAD} text-end`}>
                {t("tokens")}
              </th>
              <th scope="col" className={`${HEAD} hidden text-end sm:table-cell`}>
                {t("requests")}
              </th>
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => (
              <tr key={row.key ?? ""}>
                <th
                  scope="row"
                  className={`${CELL} text-start font-medium [overflow-wrap:anywhere]`}
                >
                  {row.key === null ? (
                    t("system")
                  ) : (
                    <Link
                      href={usageHref(base, { ...query, person: row.key })}
                      className="text-accent hover:underline"
                    >
                      {row.label ?? t("left")}
                    </Link>
                  )}
                </th>
                {credits ? <td className={NUMBER}>{format.number(row.credits)}</td> : null}
                <td className={NUMBER}>{format.number(row.tokens)}</td>
                <td className={`${NUMBER} hidden sm:table-cell`}>{format.number(row.requests)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </CardContent>
    </Card>
  );
}
