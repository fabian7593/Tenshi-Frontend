"use client";

import { useTranslations } from "next-intl";
import Link from "next/link";
import { useState } from "react";
import { Button, cn } from "@/components/ui";
import type { TrialPaymentMethod } from "@/lib/capabilities";
import { intentQuery } from "@/lib/session/plan-intent";
import {
  availableIntervals,
  featuredCode,
  priceFor,
  trialNote,
  yearlySavingPercent,
  type PageInterval,
  type PlanView,
} from "../plan-rules";
import { PriceCard } from "./price-card";

/**
 * The cards of the price page with the selector "monthly / yearly" (only when some plan sells both). The chosen interval
 * lives in the browser; the plans, the card that stands out and the trial mode come from the server.
 */
export function PricingGrid({
  plans,
  trialMode,
  now,
  destination,
}: {
  plans: readonly PlanView[];
  trialMode: TrialPaymentMethod;
  /** When the page was drawn (ISO), so the day of the first charge is counted from it. */
  now: string;
  /** Where the button of a card goes: the sign-up with the plan chosen, the sign-in, or the app. */
  destination: "register" | "sign-in" | "app";
}) {
  const t = useTranslations("billing.pricing");
  const intervals = availableIntervals(plans);
  const [interval, chooseInterval] = useState<PageInterval>("month");
  const saving = yearlySavingPercent(plans);
  const featured = featuredCode(plans);

  return (
    <div className="flex flex-col gap-8">
      {intervals.length > 0 ? (
        <div className="flex flex-wrap items-center justify-center gap-3">
          <div
            role="group"
            aria-label={t("interval.label")}
            className="inline-flex rounded-full border border-border bg-surface p-1"
          >
            {intervals.map((value) => (
              <button
                key={value}
                type="button"
                aria-pressed={interval === value}
                onClick={() => {
                  chooseInterval(value);
                }}
                className={cn(
                  "min-h-10 cursor-pointer rounded-full px-5 text-sm font-semibold transition-[color,background-color] duration-[var(--duration)]",
                  interval === value
                    ? "bg-accent text-accent-contrast"
                    : "text-muted hover:bg-surface-hover hover:text-text active:bg-surface-2",
                )}
              >
                {t(`interval.${value}`)}
              </button>
            ))}
          </div>
          {saving === null ? null : (
            <span className="text-sm text-muted">{t("interval.saving", { percent: saving })}</span>
          )}
        </div>
      ) : null}
      <div className="grid gap-5 [grid-template-columns:repeat(auto-fit,minmax(min(100%,280px),1fr))]">
        {plans.map((plan) => {
          const price = priceFor(plan, interval);
          const trial = trialNote(price, trialMode, new Date(now));
          const label =
            trial.kind !== "none"
              ? t("cta.trial")
              : price === null
                ? t("cta.free")
                : t("cta.choose", { name: plan.name });
          const href =
            destination === "register"
              ? `/register${intentQuery({ plan: plan.code, price: price?.id ?? null })}`
              : destination === "sign-in"
                ? "/sign-in"
                : // TODO(2b.2): the screen that chooses or changes the plan of the subscription replaces this link.
                  "/app";
          return (
            <PriceCard
              key={plan.code}
              plan={plan}
              price={price}
              featured={plan.code === featured}
              trial={trial}
              action={
                <Button
                  asChild
                  variant={plan.code === featured ? "primary" : "secondary"}
                  size="lg"
                  className="w-full"
                >
                  <Link href={href}>{label}</Link>
                </Button>
              }
            />
          );
        })}
      </div>
    </div>
  );
}
