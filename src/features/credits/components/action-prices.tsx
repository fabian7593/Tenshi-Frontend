import { useTranslations } from "next-intl";
import type { ActionPriceView } from "../rules";

/** "What each action costs": the name, the text of the platform and the credits of each action that charges today. */
export function ActionPrices({ prices }: { prices: readonly ActionPriceView[] }) {
  const t = useTranslations("credits.wallet.prices");
  return (
    <ul className="m-0 flex list-none flex-col p-0" data-testid="action-prices">
      {prices.map((price) => (
        <li
          key={price.code}
          className="flex items-start justify-between gap-4 border-b border-border py-3 first:pt-0 last:border-b-0 last:pb-0"
          data-testid={`action-price-${price.code}`}
        >
          <div className="flex min-w-0 flex-col gap-0.5">
            <span className="text-sm font-semibold [overflow-wrap:anywhere]">{price.name}</span>
            {price.description === null ? null : (
              <span className="text-[13px] text-muted">{price.description}</span>
            )}
          </div>
          <span className="shrink-0 text-sm font-semibold tabular-nums">
            {t("cost", { count: price.credits })}
          </span>
        </li>
      ))}
    </ul>
  );
}
