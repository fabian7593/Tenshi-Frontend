import { getTranslations } from "next-intl/server";
import { getLocale } from "next-intl/server";
import { Card, CardContent, CardHeader, CardTitle, InlineAlert } from "@/components/ui";
import Link from "@/components/ui/link";
import { can, hasModule, type SessionContext } from "@/lib/session";
import type { SessionData } from "@/lib/session/payload";
import { AdjustButton } from "./components/adjust-button";
import { getWallet, type WalletOwnerType } from "./dal/platform";
import { CREDIT_PERMISSIONS as P } from "./state";

/**
 * The card "Credits" of a company (or, in a single-company app, of an account) in the console of the platform: its
 * balance, and the adjust for who holds `credits.adjust`. Nothing is drawn when the module is off or the person cannot read
 * wallets; the backend decides in the end.
 */
export async function CreditsAdjustSection({
  session,
  context,
  ownerType,
  ownerId,
}: {
  session: SessionData;
  context: SessionContext;
  ownerType: WalletOwnerType;
  ownerId: string;
}) {
  if (!hasModule(context, "credits") || !can(context, P.walletRead)) return null;
  const [t, locale, wallet] = await Promise.all([
    getTranslations("credits.platform.adjust"),
    getLocale(),
    getWallet(session, ownerType, ownerId),
  ]);
  const number = new Intl.NumberFormat(locale);
  const paidBy = wallet.ok ? wallet.value.paidBy : null;
  return (
    <Card data-testid="credits-section">
      <CardHeader>
        <CardTitle>{t("title")}</CardTitle>
      </CardHeader>
      <CardContent className="flex flex-col gap-4">
        <p className="m-0 text-sm text-muted">{t("description")}</p>
        {paidBy === null ? null : (
          <InlineAlert tone="info">
            <p className="m-0" data-testid="credits-paid-by">
              {t("paidBy", { agency: paidBy.name })}{" "}
              <Link href={`/platform/organizations/${encodeURIComponent(paidBy.id)}`}>
                {t("seeAgency")}
              </Link>
            </p>
          </InlineAlert>
        )}
        {wallet.ok ? (
          <dl className="m-0 grid grid-cols-3 gap-3 text-sm">
            <div>
              <dt className="text-muted">{t("balance")}</dt>
              <dd className="m-0 font-semibold" data-testid="credits-balance">
                {number.format(wallet.value.balance)}
              </dd>
            </div>
            <div>
              <dt className="text-muted">{t("reserved")}</dt>
              <dd className="m-0 font-semibold">{number.format(wallet.value.reserved)}</dd>
            </div>
            <div>
              <dt className="text-muted">{t("available")}</dt>
              <dd className="m-0 font-semibold">{number.format(wallet.value.available)}</dd>
            </div>
          </dl>
        ) : (
          <InlineAlert tone="warning">{t("loadError")}</InlineAlert>
        )}
        {can(context, P.walletAdjust) && paidBy === null ? (
          <AdjustButton ownerType={ownerType} ownerId={ownerId} />
        ) : null}
      </CardContent>
    </Card>
  );
}
