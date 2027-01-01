"use client";

import { useTranslations } from "next-intl";
import Link from "@/components/ui/link";
import { useState } from "react";
import { Button, WholePageLink } from "@/components/ui";
import type { TrialPaymentMethod } from "@/lib/capabilities";
import { intentQuery } from "@/lib/session/plan-intent";
import {
  bestSaving,
  featuredCode,
  priceFor,
  trialNote,
  waysOf,
  type PlanView,
  type PriceView,
} from "../plan-rules";
import { seatsFor } from "../seat-rules";
import { NO_TRIAL, NotOnSale } from "./not-on-sale";
import { PayWaySwitch } from "./pay-way-switch";
import { PlanGrid } from "./plan-grid";
import { PriceCard } from "./price-card";
import { SeatPicker } from "./seat-picker";

/** What the cards need, read on the server (`public-pricing.ts`). */
export interface PricingData {
  plans: readonly PlanView[];
  trialMode: TrialPaymentMethod;
  /** When the page was drawn (ISO), so the day of the first charge is counted from it. */
  now: string;
  /** There is a way to pay here. Without one a plan with a price is shown, but it cannot be chosen: it is not on sale yet. */
  payable: boolean;
  /** The visitor can have the free days: anybody without a session, and a customer who has not used them. */
  offersTrial: boolean;
  /** Where the button of a card goes: the sign-up with the plan chosen, the sign-in, or the screen of the plans. */
  destination: "register" | "sign-in" | "plans";
}

/**
 * The cards of the price page with the selector of the way of paying (only when some plan has two or more). The chosen way
 * and the number of people of a price per person live in the browser (and travel in the address of the button); the plans,
 * the card that stands out and the trial mode come from the server.
 */
export function PricingGrid({
  plans,
  trialMode,
  now,
  payable,
  offersTrial,
  destination,
  onLanding = false,
}: PricingData & {
  /**
   * The cards are a section of the landing: their names are one level lower, and their buttons load the next page whole
   * (the landing carries only its own texts, specs/150-landing.md, section 4.2).
   */
  onLanding?: boolean;
}) {
  const ToPlan = onLanding ? WholePageLink : Link;
  const t = useTranslations("billing.pricing");
  const ways = waysOf(plans);
  const [way, chooseWay] = useState(ways[0]?.key ?? null);
  // One number of people for the whole page: changing it in a card changes every card, so they can be compared
  const [seats, chooseSeats] = useState(1);
  const saving = bestSaving(plans);
  const featured = featuredCode(plans);
  const queryOf = (plan: PlanView, price: PriceView | null): string => {
    const people = seatsFor(price, seats);
    return intentQuery({
      plan: plan.code,
      price: price?.id ?? null,
      ...(people === null ? {} : { seats: people }),
    });
  };

  return (
    <div className="flex flex-col gap-8">
      <PayWaySwitch
        ways={ways}
        value={way}
        onChange={chooseWay}
        saving={saving}
        align={onLanding ? "start" : "center"}
      />
      <PlanGrid count={plans.length}>
        {plans.map((plan) => {
          const price = priceFor(plan, way);
          const offered = trialNote(offersTrial ? price : null, trialMode, new Date(now));
          // Free, paid here, or free days that ask for no card: anything else would end in a page that cannot charge
          const onSale = price === null || payable || offered.kind === "noCard";
          const trial = onSale ? offered : NO_TRIAL;
          const label =
            trial.kind !== "none"
              ? t("cta.trial")
              : price === null
                ? t("cta.free")
                : t("cta.choose", { name: plan.name });
          const href =
            destination === "register"
              ? `/register${queryOf(plan, price)}`
              : destination === "sign-in"
                ? "/sign-in"
                : `/billing/plans${queryOf(plan, price)}`;
          return (
            <PriceCard
              key={plan.code}
              plan={plan}
              price={price}
              heading={onLanding ? "h3" : "h2"}
              featured={plan.code === featured}
              trial={trial}
              seats={
                price?.perSeat === true ? (
                  <SeatPicker price={price} seats={seats} onChange={chooseSeats} />
                ) : null
              }
              action={
                onSale ? (
                  <Button
                    asChild
                    variant={plan.code === featured ? "primary" : "secondary"}
                    size="lg"
                    className="w-full"
                  >
                    <ToPlan href={href}>{label}</ToPlan>
                  </Button>
                ) : (
                  <NotOnSale />
                )
              }
            />
          );
        })}
      </PlanGrid>
    </div>
  );
}
