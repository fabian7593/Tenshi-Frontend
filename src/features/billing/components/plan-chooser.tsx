"use client";

import { useFormatter, useTranslations } from "next-intl";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, useTransition } from "react";
import { Button, InlineAlert, cn } from "@/components/ui";
import { useErrorText } from "@/lib/api-error/use-error-text";
import type { TrialPaymentMethod } from "@/lib/capabilities";
import type { PlanIntent } from "@/lib/session/plan-intent";
import { consumePlanIntentAction, startTrialAction } from "../actions/subscription";
import {
  availableIntervals,
  featuredCode,
  priceFor,
  trialNote,
  yearlySavingPercent,
  type PageInterval,
  type PlanView,
} from "../plan-rules";
import type { QuotaNotice } from "../quota";
import { offerFor, type MySubscription } from "../subscription-rules";
import { ChangeDialog } from "./change-dialog";
import { IntervalSwitch } from "./interval-switch";
import { LimitReached } from "./limit-reached";
import { PriceCard } from "./price-card";

/**
 * The screen that chooses or changes the plan: the same cards as the price page, the plan of the account marked, the
 * plan the visitor chose on the price page pointed out (and its cookie used up). With no subscription a price with a
 * free trial and no card at the start starts the trial (once); with one, another recurring price opens the quote of the
 * change. Anything that needs a payment has no button yet: TODO(2b.3).
 */
export function PlanChooser({
  plans,
  trialMode,
  now,
  mine,
  canManage,
  intent: arrived,
}: {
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
  const format = useFormatter();
  const errors = useErrorText();
  const router = useRouter();
  // The choice of the price page is kept from the first render: using up its cookie draws the page again without it
  const [intent] = useState(arrived);
  const intervals = availableIntervals(plans);
  const chosenPlan = intent === null ? undefined : plans.find((plan) => plan.code === intent.plan);
  const chosenPrice = chosenPlan?.prices.find((price) => price.id === intent?.price);
  const [interval, chooseInterval] = useState<PageInterval>(
    chosenPrice?.interval === "year" && intervals.includes("year") ? "year" : "month",
  );
  const [changing, setChanging] = useState<{ priceId: number; name: string } | null>(null);
  const [started, setStarted] = useState<string | null>(null);
  const [failure, setFailure] = useState<string | undefined>(undefined);
  const [quota, setQuota] = useState<QuotaNotice | null>(null);
  const [pending, startTransition] = useTransition();
  const key = useRef<string | null>(null);
  const saving = yearlySavingPercent(plans);
  const featured = featuredCode(plans);
  const when = new Date(now);

  // The cookie of the chosen plan was used: it is not needed any more (the page keeps the choice in this render).
  const hasIntent = intent !== null;
  useEffect(() => {
    if (hasIntent) void consumePlanIntentAction();
  }, [hasIntent]);

  const startTrial = (planCode: string, priceId: number) => {
    setFailure(undefined);
    key.current ??= crypto.randomUUID();
    const attempt = key.current;
    startTransition(async () => {
      const result = await startTrialAction(planCode, priceId, attempt);
      if (result.ok === true && result.endsAt !== undefined) {
        key.current = null;
        setStarted(format.dateTime(new Date(result.endsAt), { dateStyle: "long" }));
        router.refresh();
      } else {
        setQuota(result.quota ?? null);
        setFailure(result.quota === undefined ? errors.text(result.view) : undefined);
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
      {quota === null ? null : <LimitReached notice={quota} canChange={canManage} />}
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
      {canManage ? (
        <p className="m-0 text-center text-sm text-muted">{t("payLater")}</p>
      ) : (
        <p className="m-0 text-center text-sm text-muted" data-testid="choose-read-only">
          {t("readOnly")}
        </p>
      )}
      <IntervalSwitch
        intervals={intervals}
        value={interval}
        onChange={chooseInterval}
        saving={saving}
      />
      <div className="grid gap-5 [grid-template-columns:repeat(auto-fit,minmax(min(100%,280px),1fr))]">
        {plans.map((plan) => {
          const price = priceFor(plan, interval);
          const trial = trialNote(price, trialMode, when);
          const offer = offerFor({
            plan,
            price,
            current: mine.plan,
            subscription: mine.subscription,
            trialAvailable: mine.trialAvailable,
            trialMode,
          });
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
                action={
                  offer.kind === "current" ? (
                    <Button variant="secondary" size="lg" className="w-full" disabled>
                      {t("currentBadge")}
                    </Button>
                  ) : offer.kind === "trialUsed" ? (
                    <p className="m-0 text-center text-sm text-muted" data-testid="trial-used">
                      {t("trialUsed")}
                    </p>
                  ) : offer.kind === "startTrial" && canManage && price !== null ? (
                    <Button
                      variant={primary ? "primary" : "secondary"}
                      size="lg"
                      className="w-full"
                      loading={pending}
                      onClick={() => {
                        startTrial(plan.code, price.id);
                      }}
                    >
                      {t("trialStart", { days: offer.days })}
                    </Button>
                  ) : offer.kind === "change" && canManage && price !== null ? (
                    <Button
                      variant={primary ? "primary" : "secondary"}
                      size="lg"
                      className="w-full"
                      onClick={() => {
                        setChanging({ priceId: price.id, name: plan.name });
                      }}
                    >
                      {t("change", { name: plan.name })}
                    </Button>
                  ) : null
                }
              />
            </div>
          );
        })}
      </div>
      <p className="m-0 text-center text-[13px] text-muted">{pricing("note")}</p>
      {changing === null ? null : (
        <ChangeDialog
          priceId={changing.priceId}
          planName={changing.name}
          onClose={() => {
            setChanging(null);
          }}
        />
      )}
    </div>
  );
}
