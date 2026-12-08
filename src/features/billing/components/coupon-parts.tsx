"use client";

import { useLocale, useTranslations } from "next-intl";
import { Badge } from "@/components/ui";
import { formatMoney } from "../money";
import { stateOf, type CouponState, type CouponView } from "../coupon-admin-rules";

const TONE: Record<CouponState, "success" | "neutral" | "warning"> = {
  active: "success",
  archived: "neutral",
  expired: "warning",
  usedUp: "warning",
};

/** The state of a coupon as a badge: archived by hand, ended by its day, used up, or available. */
export function CouponBadge({ coupon }: { coupon: CouponView }) {
  const t = useTranslations("billing.platformCoupons.state");
  const state = stateOf(coupon, new Date());
  return (
    <Badge tone={TONE[state]} data-testid="coupon-state" data-state={state}>
      {t(state)}
    </Badge>
  );
}

/** What a coupon takes off, in words: "20 % off" or "$5 off" (the amount of the currency of the coupon). */
export function useDiscountText() {
  const t = useTranslations("billing.platformCoupons.discount");
  const locale = useLocale();
  return (coupon: Pick<CouponView, "discountType" | "percentOff" | "amountOff" | "currency">) =>
    coupon.discountType === "percent"
      ? t("percent", { percent: coupon.percentOff ?? 0 })
      : t("amount", {
          amount: formatMoney(coupon.amountOff ?? 0, coupon.currency ?? "USD", locale),
        });
}

/** For how many charges a coupon discounts: the first only, a number of them, or every one. */
export function useDurationText() {
  const t = useTranslations("billing.platformCoupons.duration");
  return (coupon: Pick<CouponView, "duration" | "durationPeriods">) =>
    coupon.duration === "repeating"
      ? t("repeating", { count: coupon.durationPeriods ?? 1 })
      : t(coupon.duration);
}

/** How many times a coupon was redeemed, and of how many it can be ("3 of 10", "3"). */
export function useUsageText() {
  const t = useTranslations("billing.platformCoupons.usage");
  return (coupon: Pick<CouponView, "redeemedCount" | "maxRedemptions">) =>
    coupon.maxRedemptions === null
      ? t("unlimited", { count: coupon.redeemedCount })
      : t("limited", { count: coupon.redeemedCount, max: coupon.maxRedemptions });
}
