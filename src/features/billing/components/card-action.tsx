"use client";

import { useTranslations } from "next-intl";
import Link from "next/link";
import { Button } from "@/components/ui";
import { checkoutHref } from "../checkout-rules";
import type { PlanView, PriceView } from "../plan-rules";
import type { CardOffer } from "../subscription-rules";

/**
 * The button of one plan card, from what `offerFor` says. Everything that needs a payment is a link to the one checkout
 * (`/billing/checkout`); the free trial with no card starts with one click; a change opens its quote. Without the right to
 * manage the billing the card has no button (hiding is comfort: the actions ask again and the backend decides).
 */
export function CardAction({
  offer,
  plan,
  price,
  primary,
  canManage,
  payable,
  pending,
  onStartTrial,
  onChange,
}: {
  /** There is a way to pay here; without one no card leads to the checkout. */
  payable: boolean;
  offer: CardOffer;
  plan: PlanView;
  price: PriceView | null;
  primary: boolean;
  canManage: boolean;
  pending: boolean;
  onStartTrial: (planCode: string, priceId: number) => void;
  onChange: (priceId: number, name: string) => void;
}) {
  const t = useTranslations("billing.choose");
  const variant = primary ? "primary" : "secondary";
  if (offer.kind === "current")
    return (
      <Button variant="secondary" size="lg" className="w-full" disabled>
        {t("currentBadge")}
      </Button>
    );
  const trialUsed =
    offer.kind === "buy" && offer.trialUsed ? (
      <p className="m-0 text-center text-sm text-muted" data-testid="trial-used">
        {t("trialUsed")}
      </p>
    ) : null;
  if (!canManage || price === null) return trialUsed;

  if (offer.kind === "startTrial")
    return (
      <Button
        variant={variant}
        size="lg"
        className="w-full"
        loading={pending}
        onClick={() => {
          onStartTrial(plan.code, price.id);
        }}
      >
        {t("trialStart", { days: offer.days })}
      </Button>
    );
  if (offer.kind === "change")
    return (
      <Button
        variant={variant}
        size="lg"
        className="w-full"
        onClick={() => {
          onChange(price.id, plan.name);
        }}
      >
        {t("change", { name: plan.name })}
      </Button>
    );
  if ((offer.kind === "trialWithCard" || offer.kind === "buy") && payable) {
    const trial = offer.kind === "trialWithCard";
    const label =
      offer.kind === "trialWithCard"
        ? t("trialStartCard", { days: offer.days })
        : t("buy", { name: plan.name });
    return (
      <div className="flex flex-col gap-2">
        {trialUsed}
        <Button asChild variant={variant} size="lg" className="w-full">
          <Link
            href={checkoutHref({
              kind: trial ? "trial" : "buy",
              planCode: plan.code,
              priceId: price.id,
            })}
            data-testid={trial ? "trial-with-card" : "buy-plan"}
          >
            {label}
          </Link>
        </Button>
      </div>
    );
  }
  return null;
}
