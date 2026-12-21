import { useFormatter, useTranslations } from "next-intl";
import { Card, CardContent, CardHeader, CardTitle, Progress } from "@/components/ui";
import type { ClientsUseView } from "../rules";

/**
 * For an agency: how much of its credits each client used this month, the ones that used more first, and what its own team
 * used. The bars compare each one with everything that was used.
 */
export function ClientsUseCard({ use }: { use: ClientsUseView }) {
  const t = useTranslations("credits.wallet.clients");
  const format = useFormatter();
  const rows = [
    ...use.clients.map((client) => ({ id: client.id, name: client.name, used: client.used })),
    { id: "own", name: t("own"), used: use.own },
  ];
  return (
    <Card className="mt-6" data-testid="clients-use">
      <CardHeader>
        <CardTitle>{t("title")}</CardTitle>
      </CardHeader>
      <CardContent className="flex flex-col gap-4">
        <p className="m-0 text-sm text-muted">{t("body")}</p>
        {use.total === 0 ? (
          <p className="m-0 text-sm text-muted">{t("empty")}</p>
        ) : (
          <ul className="m-0 flex list-none flex-col gap-3 p-0">
            {rows.map((row) => (
              <li key={row.id} className="flex flex-col gap-1.5" data-testid="clients-use-row">
                <div className="flex items-baseline justify-between gap-3 text-sm">
                  <span className="min-w-0 truncate font-medium" title={row.name}>
                    {row.name}
                  </span>
                  <span className="shrink-0 tabular-nums">
                    {t("credits", { count: format.number(row.used) })}
                  </span>
                </div>
                <Progress label={row.name} value={(row.used / use.total) * 100} />
              </li>
            ))}
          </ul>
        )}
      </CardContent>
    </Card>
  );
}
