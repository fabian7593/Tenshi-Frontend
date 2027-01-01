"use client";

import { useTranslations } from "next-intl";
import { Button } from "@/components/ui";
import type { TrialNote } from "../plan-rules";

/** A plan that is not on sale promises no free days. */
export const NO_TRIAL: TrialNote = { kind: "none" };

/**
 * The button of a plan with a price while the app has no way to charge (no payment provider is on): the card shows what is
 * coming, and nobody signs up for something they cannot buy. It turns into the normal button as soon as a provider is on.
 */
export function NotOnSale() {
  const t = useTranslations("billing.pricing");
  return (
    <Button variant="secondary" size="lg" className="w-full" disabled data-testid="not-on-sale">
      {t("cta.notOnSale")}
    </Button>
  );
}
