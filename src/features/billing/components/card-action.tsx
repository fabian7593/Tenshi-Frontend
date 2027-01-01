"use client";

import { useFormatter, useTranslations } from "next-intl";
import { Button } from "@/components/ui";
import { CheckoutLink } from "./checkout-link";
import { NotOnSale } from "./not-on-sale";
import type { PlanOver } from "../plan-fit-rules";
import type { PlanView, PriceView } from "../plan-rules";
import type { CardOffer } from "../subscription-rules";
import { OverNotice } from "./over-notice";

/** The offers that move the account to the plan of the card: they wait while the plan does not fit. */
const MOVES: ReadonlySet<CardOffer["kind"]> = new Set([
  "startTrial",
  "trialWithCard",
  "buy",
  "change",
]);

/**
 * The button of one plan card, from what `offerFor` says. Everything that needs a payment is a link to the one checkout
 * (`/billing/checkout`); the free trial with no card starts with one click; a change opens its quote; the default plan
 * says "Back to Free" (a cancel at the end of the period, never blocked). A plan that does not fit what the company has
 * keeps its button off and says what is over. Without the right to manage the billing the card has no button (hiding is
 * comfort: the actions ask again and the backend decides).
 */
export function CardAction({
  offer,
  plan,
  price,
  primary,
  canManage,
  payable,
  pending,
  over = [],
  seats = null,
  onStartTrial,
  onChange,
  onBackToDefault,
}: {
  /** There is a way to pay here; without one no card leads to the checkout, and the plan says it is not on sale yet. */
  payable: boolean;
  offer: CardOffer;
  plan: PlanView;
  price: PriceView | null;
  primary: boolean;
  canManage: boolean;
  pending: boolean;
  /** What the plan would not fit (`GET /me/subscription/fit`); empty when it fits. */
  over?: readonly PlanOver[];
  /** How many seats the card is for, only for a price per person. */
  seats?: number | null;
  onStartTrial: (planCode: string, priceId: number, seats: number | null) => void;
  onChange: (priceId: number, name: string) => void;
  onBackToDefault: () => void;
}) {
  const t = useTranslations("billing.choose");
  const format = useFormatter();
  const variant = primary ? "primary" : "secondary";
  if (offer.kind === "current")
    return (
      <Button variant="secondary" size="lg" className="w-full" disabled>
        {t("currentBadge")}
      </Button>
    );
  if (offer.kind === "returning")
    return (
      <p className="m-0 text-center text-sm text-muted" data-testid="returning">
        {t("returning", {
          name: plan.name,
          date: format.dateTime(new Date(offer.on), { dateStyle: "long" }),
        })}
      </p>
    );
  const trialUsed =
    offer.kind === "buy" && offer.trialUsed ? (
      <p className="m-0 text-center text-sm text-muted" data-testid="trial-used">
        {t("trialUsed")}
      </p>
    ) : null;
  if (!canManage) return trialUsed;
  if (offer.kind === "backToDefault")
    return (
      <Button
        variant="secondary"
        size="lg"
        className="w-full"
        data-testid="back-to-default"
        onClick={onBackToDefault}
      >
        {t("backTo", { name: plan.name })}
      </Button>
    );
  if (price === null) return trialUsed;

  const label =
    offer.kind === "startTrial"
      ? t("trialStart", { days: offer.days })
      : offer.kind === "trialWithCard"
        ? t("trialStartCard", { days: offer.days })
        : offer.kind === "change"
          ? t("change", { name: plan.name })
          : t("buy", { name: plan.name });
  // The plan does not fit what the company has now: the move waits, and the card says what to adjust
  if (MOVES.has(offer.kind) && over.length > 0)
    return (
      <div className="flex flex-col gap-3">
        <Button variant={variant} size="lg" className="w-full" disabled data-testid="move-blocked">
          {label}
        </Button>
        <OverNotice planName={plan.name} over={over} />
      </div>
    );

  if (offer.kind === "startTrial")
    return (
      <Button
        variant={variant}
        size="lg"
        className="w-full"
        loading={pending}
        onClick={() => {
          onStartTrial(plan.code, price.id, seats);
        }}
      >
        {label}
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
        {label}
      </Button>
    );
  if (offer.kind === "trialWithCard" || offer.kind === "buy") {
    if (!payable) return <NotOnSale />;
    const trial = offer.kind === "trialWithCard";
    return (
      <div className="flex flex-col gap-2">
        {trialUsed}
        <Button asChild variant={variant} size="lg" className="w-full">
          <CheckoutLink
            request={{
              kind: trial ? "trial" : "buy",
              planCode: plan.code,
              priceId: price.id,
              seats,
            }}
            data-testid={trial ? "trial-with-card" : "buy-plan"}
          >
            {label}
          </CheckoutLink>
        </Button>
      </div>
    );
  }
  return null;
}
