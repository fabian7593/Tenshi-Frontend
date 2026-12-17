"use client";

import { useTranslations } from "next-intl";
import { useState } from "react";
import { Button } from "@/components/ui";
import type { TrialPaymentMethod } from "@/lib/capabilities";
import { bestSaving, priceFor, trialNote, waysOf, type PlanView } from "../plan-rules";
import { PayWaySwitch } from "./pay-way-switch";
import { PriceCard } from "./price-card";
import { SeatPicker } from "./seat-picker";

/** The people the preview of a price per person starts with: enough to see the total move. */
const PREVIEW_PEOPLE = 5;

/** The card of the plan as the visitors will see it, with the same selector of the way of paying as the price page. */
export function PlanPreview({
  plan,
  trialMode,
}: {
  plan: PlanView;
  trialMode: TrialPaymentMethod;
}) {
  const t = useTranslations("billing.editor.preview");
  const ways = waysOf([plan]);
  const [way, chooseWay] = useState<string | null>(null);
  const [people, setPeople] = useState(PREVIEW_PEOPLE);
  const price = priceFor(plan, way);
  return (
    <aside aria-label={t("title")} className="flex min-w-0 flex-col gap-3 lg:sticky lg:top-4">
      <div className="flex flex-col gap-0.5">
        <span className="text-sm font-semibold">{t("title")}</span>
        <span className="text-[13px] text-muted">{t("hint")}</span>
      </div>
      <PayWaySwitch
        ways={ways}
        value={way ?? ways[0]?.key ?? null}
        onChange={chooseWay}
        saving={bestSaving([plan])}
      />
      <PriceCard
        plan={plan}
        price={price}
        featured={false}
        trial={trialNote(price, trialMode, new Date())}
        seats={
          price?.perSeat === true ? (
            <SeatPicker price={price} seats={people} onChange={setPeople} />
          ) : null
        }
        action={
          <Button variant="secondary" size="lg" className="w-full" disabled>
            {price !== null && price.trialDays > 0 ? t("cta.trial") : t("cta.choose")}
          </Button>
        }
      />
    </aside>
  );
}
