import Link from "@/components/ui/link";
import { getFormatter, getTranslations } from "next-intl/server";
import { Badge, Button, Card, CardContent, CardHeader, CardTitle } from "@/components/ui";
import type { AutoPayView } from "@/features/credits/server";

/**
 * "When the credits run out": what the company chose (a pack bought by itself, or overage paid at the end of the month)
 * or nothing. Only a summary: the choice is changed in the card of the credits screen (`/credits#when-out`).
 */
export async function WhenOut({
  autoPay,
  packCredits,
}: {
  autoPay: AutoPayView;
  /** The credits of the pack the automatic payment buys; `null` when it is not known. */
  packCredits: number | null;
}) {
  const [t, format] = await Promise.all([getTranslations("ai.whenOut"), getFormatter()]);
  const number = (value: number) => format.number(value);
  const on = autoPay.mode !== null && autoPay.active;
  const card = autoPay.card?.last4 == null ? null : t("card", { last4: autoPay.card.last4 });
  const line = (() => {
    if (!on) return t("off");
    if (autoPay.mode === "top_up") {
      return packCredits === null
        ? t("topUpNoPack", { threshold: number(autoPay.threshold), max: autoPay.maxPerMonth })
        : t("topUp", {
            threshold: number(autoPay.threshold),
            credits: number(packCredits),
            max: autoPay.maxPerMonth,
          });
    }
    return t("overage", { limit: number(autoPay.overageLimit) });
  })();
  return (
    <Card data-testid="ai-when-out">
      <CardHeader>
        <CardTitle className="flex flex-wrap items-center gap-2">
          {t("title")}
          <Badge tone={on ? (autoPay.paused ? "warning" : "success") : "neutral"}>
            {on ? (autoPay.paused ? t("paused") : t("on")) : t("offBadge")}
          </Badge>
        </CardTitle>
      </CardHeader>
      <CardContent className="flex flex-col items-start gap-3">
        <p className="m-0 text-sm">{line}</p>
        {on && card !== null ? <p className="m-0 text-[13px] text-muted">{card}</p> : null}
        {autoPay.overageAvailable ? null : (
          <p className="m-0 text-[13px] text-muted">{t("noOverage")}</p>
        )}
        <Button asChild variant="secondary">
          <Link href="/credits#when-out">{t("change")}</Link>
        </Button>
      </CardContent>
    </Card>
  );
}
