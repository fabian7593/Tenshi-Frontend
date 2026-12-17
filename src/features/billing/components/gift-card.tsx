import { Gift } from "lucide-react";
import { useFormatter, useTranslations } from "next-intl";
import Link from "@/components/ui/link";
import type { ReactNode } from "react";
import { Button, Card, CardContent, CardHeader, CardTitle } from "@/components/ui";

/**
 * The plan tab of who received a plan from the platform: that it is free, until when, and the way to the plans. There is
 * no next payment, no method, nothing to cancel or resume. Who may not change the billing is told whom to ask.
 */
export function GiftCard({
  planName,
  seats = null,
  until,
  balance,
  canManage,
  payable,
  single,
}: {
  planName: string;
  /** The seats the platform gave with it, when it said how many people it is for. */
  seats?: number | null;
  /** The last day (ISO), or `null` for a gift with no end. */
  until: string | null;
  /** The money in favor of the owner, when there is any. */
  balance?: ReactNode;
  canManage: boolean;
  /** There is a way to pay here: without it nothing is said of buying. */
  payable: boolean;
  /** A single-company app: the person is the owner, so "ask the owner" makes no sense. */
  single: boolean;
}) {
  const t = useTranslations("billing.gift");
  const seatText = useTranslations("billing.seats");
  const subscription = useTranslations("billing.subscription");
  const format = useFormatter();
  return (
    <Card data-testid="subscription-gift">
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <Gift className="size-5 shrink-0 text-accent" aria-hidden="true" />
          {t("title", { plan: planName })}
        </CardTitle>
      </CardHeader>
      <CardContent className="flex flex-col gap-4">
        <p className="m-0 text-sm font-semibold" data-testid="subscription-gift-end">
          {until === null
            ? t("forever")
            : t("until", { date: format.dateTime(new Date(until), { dateStyle: "long" }) })}
        </p>
        {seats === null ? null : (
          <p className="m-0 text-sm" data-testid="subscription-gift-seats">
            {seatText("have", { seats })}
          </p>
        )}
        {balance}
        {canManage ? (
          <div className="flex flex-wrap items-center gap-3">
            <Button asChild variant="secondary">
              <Link href="/billing/plans">{t("seePlans")}</Link>
            </Button>
            {payable ? <span className="text-sm text-muted">{t("replaces")}</span> : null}
          </div>
        ) : (
          <p className="m-0 text-sm text-muted" data-testid="subscription-read-only">
            {single ? subscription("readOnlySingle") : subscription("readOnly")}
          </p>
        )}
      </CardContent>
    </Card>
  );
}
