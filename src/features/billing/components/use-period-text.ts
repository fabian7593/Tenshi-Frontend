import { useTranslations } from "next-intl";
import { shapeOf, type PricePeriod } from "../plan-rules";

/**
 * The words that follow the amount of a price: "per month", "every 3 months", "for 6 months" or "one-time payment".
 * With `perPerson`, the ones of a price per seat: "per person per month".
 */
export function usePeriodText(): (price: PricePeriod | null, perPerson?: boolean) => string {
  const t = useTranslations("billing.card");
  return (price, perPerson = false) => {
    const shape = shapeOf(price);
    if (shape.kind === "every")
      return t(`${perPerson ? "perSeat" : "every"}.${shape.interval}`, { count: shape.count });
    if (shape.kind === "prepaid")
      return t(`${perPerson ? "perSeatPrepaid" : "prepaid"}.${shape.interval}`, {
        count: shape.count * shape.periods,
      });
    return shape.kind === "once" ? t("once") : "";
  };
}
