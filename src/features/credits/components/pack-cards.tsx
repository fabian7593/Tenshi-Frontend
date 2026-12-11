import { useFormatter, useTranslations } from "next-intl";
import { Button, Card, CardContent } from "@/components/ui";
import { CheckoutLink } from "@/features/billing";
import type { PackView } from "../rules";

/**
 * The packs on sale, beside the ring. Each one links to the checkout of the plans (`kind=pack`): the credits count only when
 * the backend says the payment `succeeded`. The prices are written by the page (`price`), from the backend's minor units.
 */
export function PackCards({
  packs,
  prices,
  canBuy,
}: {
  packs: readonly PackView[];
  /** The price of each pack, already written in the money of the pack (same order as `packs`). */
  prices: readonly string[];
  canBuy: boolean;
}) {
  const t = useTranslations("credits.wallet.packs");
  const format = useFormatter();
  if (packs.length === 0)
    return (
      <p className="m-0 text-sm text-muted" data-testid="packs-none">
        {t("none")}
      </p>
    );
  return (
    <ul className="m-0 grid list-none gap-3 p-0 sm:grid-cols-2" data-testid="pack-list">
      {packs.map((pack, index) => (
        <li key={pack.id}>
          <Card data-testid={`pack-${String(pack.id)}`}>
            <CardContent className="flex flex-col gap-3 pt-5">
              <div>
                <p className="m-0 font-semibold">{pack.name}</p>
                <p className="m-0 text-sm text-muted">
                  {t("credits", { count: format.number(pack.credits) })}
                </p>
              </div>
              <p className="m-0 font-display text-xl font-bold">{prices[index]}</p>
              {canBuy ? (
                <Button asChild variant="primary" size="sm">
                  {/* The same checkout of the plans: `priceId` carries the id of the pack */}
                  <CheckoutLink
                    request={{ kind: "pack", planCode: null, priceId: pack.id }}
                    data-testid={`pack-buy-${String(pack.id)}`}
                  >
                    {t("buy")}
                  </CheckoutLink>
                </Button>
              ) : null}
            </CardContent>
          </Card>
        </li>
      ))}
    </ul>
  );
}
