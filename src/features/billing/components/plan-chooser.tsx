"use client";

import { useFormatter, useTranslations } from "next-intl";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, useTransition } from "react";
import { InlineAlert, cn } from "@/components/ui";
import { useErrorText } from "@/lib/api-error/use-error-text";
import type { TrialPaymentMethod } from "@/lib/capabilities";
import type { PlanIntent } from "@/lib/session/plan-intent";
import { consumePlanIntentAction, startTrialAction } from "../actions/subscription";
import {
  bestSaving,
  featuredCode,
  priceFor,
  trialNote,
  wayOf,
  waysOf,
  type PlanView,
} from "../plan-rules";
import type { FitMap, PlanOver } from "../plan-fit-rules";
import type { QuotaNotice } from "../quota";
import { minSeats, seatsFor, startingSeats } from "../seat-rules";
import { giftOf, givesTrial, offerFor, type MySubscription } from "../subscription-rules";
import { BackToDefaultDialog } from "./back-to-default";
import { CardAction } from "./card-action";
import { ChangeDialog } from "./change-dialog";
import { LimitReached } from "./limit-reached";
import { OverNotice } from "./over-notice";
import { PayWaySwitch } from "./pay-way-switch";
import { PlanGrid } from "./plan-grid";
import { PriceCard } from "./price-card";
import { SeatPicker } from "./seat-picker";

/**
 * The screen that chooses or changes the plan: the same cards as the price page, the plan of the account marked, the
 * plan the person chose before (kept on the server, with the cookie as a fallback) pointed out and then used up. With no
 * subscription a price with a free trial and no card at the start starts the trial (once); anything that pays goes to the
 * checkout; with a subscription, another recurring price opens the quote of the change and the default plan is the way
 * back ("Back to Free"). With a plan the platform gave, one line says that buying a plan takes its place, and no card
 * offers a trial. A plan that does not fit what the company has now keeps its button off and says what is over. A price per
 * person asks how many, starting at the people there are now.
 */
export function PlanChooser({
  plans,
  trialMode,
  now,
  mine,
  canManage,
  intent: arrived,
  canceled = false,
  payable,
  fits = {},
}: {
  /** The backend has a way to pay that this web can use: without it no card leads to the checkout. */
  payable: boolean;
  /** What each plan would not fit, by code (`GET /me/subscription/fit`); a plan that fits is not in it. */
  fits?: FitMap;
  /** The customer came back from a checkout they canceled: nothing was charged. */
  canceled?: boolean;
  plans: readonly PlanView[];
  trialMode: TrialPaymentMethod;
  /** When the page was drawn (ISO). */
  now: string;
  mine: MySubscription;
  canManage: boolean;
  /** The plan the visitor chose on the price page, if any. */
  intent: PlanIntent | null;
}) {
  const t = useTranslations("billing.choose");
  const pricing = useTranslations("billing.pricing");
  const gifts = useTranslations("billing.gift");
  const seatText = useTranslations("billing.seats");
  const format = useFormatter();
  const errors = useErrorText();
  const router = useRouter();
  // The choice of the price page is kept from the first render: using up its cookie draws the page again without it
  const [intent] = useState(arrived);
  const ways = waysOf(plans);
  const chosenPlan = intent === null ? undefined : plans.find((plan) => plan.code === intent.plan);
  const chosenPrice = chosenPlan?.prices.find((price) => price.id === intent?.price);
  // The way of paying chosen on the price page, when it is still one of the options
  const [way, chooseWay] = useState(() => {
    const wanted = chosenPrice === undefined ? null : wayOf(chosenPrice);
    return ways.find((option) => option.key === wanted)?.key ?? ways[0]?.key ?? null;
  });
  // How many people a price per person is for: one number for every card, never below the people there are now
  const least = minSeats(mine.seats);
  const [seats, chooseSeats] = useState(() => startingSeats(arrived?.seats, mine.seats));
  const [changing, setChanging] = useState<{
    priceId: number;
    name: string;
    seats: number | null;
  } | null>(null);
  const [backing, setBacking] = useState<{ name: string; code: string; on: string } | null>(null);
  const [started, setStarted] = useState<string | null>(null);
  const [failure, setFailure] = useState<string | undefined>(undefined);
  const [quota, setQuota] = useState<QuotaNotice | null>(null);
  const [over, setOver] = useState<{ name: string; items: PlanOver[] } | null>(null);
  const [pending, startTransition] = useTransition();
  const key = useRef<string | null>(null);
  const saving = bestSaving(plans);
  const featured = featuredCode(plans);
  const when = new Date(now);
  const gift = giftOf(mine.subscription);

  // The cookie of the chosen plan was used: it is not needed any more (the page keeps the choice in this render).
  const hasIntent = intent !== null;
  useEffect(() => {
    if (hasIntent) void consumePlanIntentAction();
  }, [hasIntent]);

  const startTrial = (planCode: string, priceId: number, people: number | null) => {
    setFailure(undefined);
    setOver(null);
    key.current ??= crypto.randomUUID();
    const attempt = key.current;
    startTransition(async () => {
      const result = await startTrialAction(planCode, priceId, attempt, people);
      if (result.ok === true && result.endsAt !== undefined) {
        key.current = null;
        setStarted(format.dateTime(new Date(result.endsAt), { dateStyle: "long" }));
        router.refresh();
      } else {
        setQuota(result.quota ?? null);
        // The plan does not fit what the company has (`409 plan_over_limit`): the same notice as the card
        const name = plans.find((plan) => plan.code === planCode)?.name ?? planCode;
        setOver(result.over === undefined ? null : { name, items: result.over });
        setFailure(
          result.quota === undefined && result.over === undefined
            ? errors.text(result.view)
            : undefined,
        );
        // The trial was used (even a second ago in another tab): the cards are drawn again without it
        if (result.view?.reason === "trial_not_available") router.refresh();
      }
    });
  };

  return (
    <div className="flex flex-col gap-6">
      {started === null ? null : (
        <InlineAlert tone="success">
          <p className="m-0" data-testid="trial-started">
            {t("trialStarted", { date: started })}
          </p>
        </InlineAlert>
      )}
      {canceled ? (
        <InlineAlert tone="info">
          <p className="m-0" data-testid="checkout-canceled">
            {t("canceled")}
          </p>
        </InlineAlert>
      ) : null}
      {quota === null ? null : <LimitReached notice={quota} canChange={canManage} />}
      {over === null ? null : <OverNotice planName={over.name} over={over.items} live />}
      {failure === undefined ? null : (
        <InlineAlert tone="danger">
          <p className="m-0">{failure}</p>
        </InlineAlert>
      )}
      {chosenPlan === undefined ? null : (
        <InlineAlert tone="info">
          <p className="m-0" data-testid="chosen-plan">
            {t("chosen", { name: chosenPlan.name })}
          </p>
        </InlineAlert>
      )}
      {gift === null ? null : (
        <InlineAlert tone="info">
          <p className="m-0" data-testid="choose-gift">
            {gifts("choose", { name: mine.plan?.name ?? "" })}
          </p>
        </InlineAlert>
      )}
      {canManage ? (
        <p className="m-0 text-center text-sm text-muted">{t("paySafe")}</p>
      ) : (
        <p className="m-0 text-center text-sm text-muted" data-testid="choose-read-only">
          {t("readOnly")}
        </p>
      )}
      <PayWaySwitch ways={ways} value={way} onChange={chooseWay} saving={saving} />
      <PlanGrid count={plans.length}>
        {plans.map((plan) => {
          const price = priceFor(plan, way);
          const offer = offerFor({
            plan,
            price,
            current: mine.plan,
            subscription: mine.subscription,
            trialAvailable: mine.trialAvailable,
            trialMode,
          });
          // Free days are written only where the button gives them: not to who used the trial, or pays a plan already
          // and not where the free days ask for a card that cannot be given here
          const gives = givesTrial(offer) && (payable || offer.kind !== "trialWithCard");
          const trial = trialNote(gives ? price : null, trialMode, when);
          const primary = plan.code === featured;
          return (
            <div
              key={plan.code}
              data-testid="choose-card"
              data-plan={plan.code}
              data-offer={offer.kind}
              data-chosen={plan.code === chosenPlan?.code ? "true" : undefined}
              className={cn(
                "flex rounded-lg [&>*]:w-full",
                plan.code === chosenPlan?.code ? "ring-2 ring-accent" : "",
              )}
            >
              <PriceCard
                plan={plan}
                price={price}
                featured={primary}
                trial={trial}
                seats={
                  price?.perSeat !== true ? null : offer.kind === "current" ? (
                    <p className="m-0 text-sm font-semibold" data-testid="seat-have">
                      {seatText("have", { seats: mine.seats?.quantity ?? least })}
                    </p>
                  ) : (
                    <SeatPicker price={price} seats={seats} min={least} onChange={chooseSeats} />
                  )
                }
                action={
                  <CardAction
                    offer={offer}
                    plan={plan}
                    price={price}
                    primary={primary}
                    canManage={canManage}
                    payable={payable}
                    pending={pending}
                    over={fits[plan.code] ?? []}
                    seats={seatsFor(price, seats)}
                    onStartTrial={startTrial}
                    onChange={(priceId, name) => {
                      setChanging({ priceId, name, seats: seatsFor(price, seats) });
                    }}
                    onBackToDefault={() => {
                      if (offer.kind === "backToDefault")
                        setBacking({ name: plan.name, code: plan.code, on: offer.on });
                    }}
                  />
                }
              />
            </div>
          );
        })}
      </PlanGrid>
      <p className="m-0 text-center text-[13px] text-muted">{pricing("note")}</p>
      {changing === null ? null : (
        <ChangeDialog
          payable={payable}
          priceId={changing.priceId}
          seats={changing.seats}
          planName={changing.name}
          currentPlanCode={mine.plan?.code ?? null}
          onClose={() => {
            setChanging(null);
          }}
        />
      )}
      {backing === null ? null : (
        <BackToDefaultDialog
          defaultName={backing.name}
          currentName={mine.plan?.name ?? ""}
          on={backing.on}
          over={fits[backing.code] ?? []}
          onClose={() => {
            setBacking(null);
          }}
        />
      )}
    </div>
  );
}
