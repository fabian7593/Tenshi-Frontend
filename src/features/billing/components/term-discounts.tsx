"use client";

import { useTranslations } from "next-intl";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Button, InlineAlert, toast } from "@/components/ui";
import type { PlanView } from "../plan-rules";
import {
  EMPTY_TERMS,
  TERMS,
  soldTerm,
  termPrices,
  termsWrong,
  type TermDraft,
} from "../term-rules";
import type { RefusedPrice } from "../unsold-price";
import { TermFields } from "./term-fields";
import { RefusedPriceText } from "./unsold-notice";
import { useAddPrices } from "./use-add-prices";

/**
 * The discounts of a plan that exists, under its prices: type the percents and put them on sale. What is typed belongs to
 * the editor, because the check "Can this plan lose money?" counts it too.
 */
export function TermDiscounts({
  plan,
  terms,
  onTerms,
}: {
  plan: PlanView;
  terms: TermDraft;
  onTerms: (next: TermDraft) => void;
}) {
  const t = useTranslations("billing.terms");
  const router = useRouter();
  const [refused, setRefused] = useState<RefusedPrice | null>(null);
  const { pending, add } = useAddPrices();
  const prices = termPrices(plan, terms);
  const allSold = TERMS.every((months) => soldTerm(plan, months) !== undefined);

  const save = () => {
    setRefused(null);
    add(plan.id, prices, (problem) => {
      if (problem === null) {
        onTerms(EMPTY_TERMS);
        toast({ title: t("created"), tone: "success" });
      } else setRefused(problem);
      router.refresh();
    });
  };

  return (
    <section
      aria-labelledby="terms-title"
      data-testid="term-discounts"
      className="flex flex-col gap-3 rounded-md border border-border p-4"
    >
      <h2 id="terms-title" className="m-0 text-sm font-semibold">
        {t("title")}
      </h2>
      {refused === null ? null : (
        <InlineAlert tone="danger">
          <RefusedPriceText refused={refused} first={false} />
        </InlineAlert>
      )}
      <TermFields plan={plan} value={terms} onChange={onTerms} />
      {allSold ? null : (
        <div>
          <Button
            variant="secondary"
            loading={pending}
            disabled={prices.length === 0 || termsWrong(terms)}
            onClick={save}
          >
            {t("create")}
          </Button>
        </div>
      )}
    </section>
  );
}
