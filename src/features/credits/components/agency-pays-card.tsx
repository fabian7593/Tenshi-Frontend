import { ShieldCheck } from "lucide-react";
import { useFormatter, useTranslations } from "next-intl";
import { Card, CardContent, CardHeader, CardTitle, InlineAlert } from "@/components/ui";
import type { AgencyPaysView } from "../rules";

/**
 * The wallet of a client whose agency pays the credits: who pays, how much this space used this month and, when none are
 * left, who to ask. Nothing to buy and no number of the agency.
 */
export function AgencyPaysCard({ pays }: { pays: AgencyPaysView }) {
  const t = useTranslations("credits.wallet.agencyPays");
  const format = useFormatter();
  return (
    <Card data-testid="agency-pays">
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <ShieldCheck className="size-5 shrink-0 text-success" aria-hidden="true" />
          {t("title", { agency: pays.name })}
        </CardTitle>
      </CardHeader>
      <CardContent className="flex flex-col gap-4">
        <p className="m-0 text-sm text-muted">{t("body", { agency: pays.name })}</p>
        <p className="m-0 text-sm">
          <span className="font-display text-2xl font-bold" data-testid="agency-pays-used">
            {format.number(pays.usedThisMonth)}
          </span>{" "}
          <span className="text-muted">{t("used")}</span>
        </p>
        {pays.hasCredits ? null : (
          <InlineAlert tone="warning">
            <p className="m-0 font-semibold" data-testid="agency-pays-empty">
              {t("emptyTitle")}
            </p>
            <p className="m-0">{t("emptyBody", { agency: pays.name })}</p>
          </InlineAlert>
        )}
      </CardContent>
    </Card>
  );
}
