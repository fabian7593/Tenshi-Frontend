"use client";

import Link from "next/link";
import { useLocale, useTranslations } from "next-intl";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { Button, InlineAlert, toast } from "@/components/ui";
import type { ApiIssue } from "@/lib/api-error";
import { useErrorText } from "@/lib/api-error/use-error-text";
import type { TrialPaymentMethod } from "@/lib/capabilities";
import { savePlanAction, savePriceAction } from "../actions/plans";
import { DEFAULT_CURRENCY, decimalSeparator, minorDigits } from "../money";
import {
  EMPTY_DRAFT,
  EMPTY_PRICE,
  checkPrice,
  draftIssues,
  draftOf,
  previewOf,
  type PlanDraft,
  type PriceDraft,
} from "../plan-draft";
import { priceFor, trialNote, type PlanView } from "../plan-rules";
import { FormSection } from "./form-section";
import { PlanBasics } from "./plan-basics";
import { PlanCredits, PlanFeatures, PlanLimits } from "./plan-limits";
import { PriceCard } from "./price-card";
import { PriceFields } from "./price-fields";
import { PricesSection } from "./prices-section";

/** What the person may do here; the actions ask the session again. */
export interface EditorPermissions {
  create: boolean;
  update: boolean;
  priceCreate: boolean;
  priceUpdate: boolean;
}

/**
 * The plan editor, a full page: the sections at the left and the live preview of the price card at the right (the same
 * component as `/pricing`). A new plan can take its first price here; a plan that exists manages its prices in their own
 * section, because a price in use is archived, never edited. The save bar stays at the bottom, also on a phone.
 */
export function PlanEditor({
  plan,
  trialMode,
  creditsOn,
  can,
}: {
  /** `null`: a new plan. */
  plan: PlanView | null;
  trialMode: TrialPaymentMethod;
  /** The module credits is on: the plan can give credits each period. */
  creditsOn: boolean;
  can: EditorPermissions;
}) {
  const t = useTranslations("billing.editor");
  const errors = useErrorText();
  const locale = useLocale();
  const router = useRouter();
  const creating = plan === null;
  const [draft, setDraft] = useState<PlanDraft>(plan === null ? EMPTY_DRAFT : draftOf(plan));
  const [firstPrice, setFirstPrice] = useState<PriceDraft>(EMPTY_PRICE);
  const [issues, setIssues] = useState<readonly ApiIssue[]>([]);
  const [priceIssues, setPriceIssues] = useState<readonly ApiIssue[]>([]);
  const [notice, setNotice] = useState<string | undefined>(undefined);
  const [pending, startTransition] = useTransition();
  const currency =
    plan === null ? DEFAULT_CURRENCY : (plan.prices[0]?.currency ?? DEFAULT_CURRENCY);
  const withPrice = creating && can.priceCreate;
  const wantsPrice = withPrice && firstPrice.amount.trim() !== "";

  const priceContext = {
    planId: 1,
    currency,
    decimal: decimalSeparator(locale),
    digits: minorDigits(currency),
  };
  const typed = wantsPrice ? checkPrice(firstPrice, priceContext) : null;
  const prices = plan?.prices ?? (typed?.ok === true ? [typed.preview] : []);
  const preview = previewOf(draft, prices, currency);
  const previewPrice = priceFor(preview, "month");

  const save = () => {
    setNotice(undefined);
    const found = draftIssues(draft, creating);
    const priceCheck = wantsPrice ? checkPrice(firstPrice, priceContext) : null;
    setIssues(found);
    setPriceIssues(priceCheck !== null && !priceCheck.ok ? priceCheck.issues : []);
    if (found.length > 0 || (priceCheck !== null && !priceCheck.ok)) return;
    startTransition(async () => {
      const result = await savePlanAction(plan?.id ?? null, draft);
      if (result.ok !== true || result.plan === undefined) {
        const view = result.view ?? { kind: "unavailable" as const };
        setIssues(view.issues ?? []);
        if (view.reason === "plan_code_taken") setIssues([{ field: "code", code: "duplicate" }]);
        setNotice(errors.text(view));
        return;
      }
      if (wantsPrice) {
        const added = await savePriceAction(result.plan.id, null, firstPrice, currency);
        if (added.ok !== true) {
          // The plan exists now: finish the price on its own page, where a new price can be added again
          toast({ title: t("savedWithoutPrice"), tone: "info" });
          router.push(`/platform/plans/${result.plan.id}`);
          return;
        }
      }
      toast({ title: creating ? t("created") : t("saved"), tone: "success" });
      router.push("/platform/plans");
    });
  };

  const readOnly = creating ? !can.create : !can.update;
  return (
    <div className="flex flex-col gap-5" data-testid="plan-editor">
      {notice === undefined ? null : <InlineAlert tone="danger">{notice}</InlineAlert>}
      {readOnly ? <InlineAlert tone="info">{t("readOnly")}</InlineAlert> : null}
      <div className="grid items-start gap-5 lg:grid-cols-[minmax(0,1fr)_340px]">
        <div className="flex min-w-0 flex-col gap-4">
          <FormSection id="basics" title={t("basics.title")}>
            <PlanBasics draft={draft} onChange={setDraft} issues={issues} creating={creating} />
          </FormSection>
          <FormSection id="limits" title={t("limits.title")} description={t("limits.body")}>
            <PlanLimits draft={draft} onChange={setDraft} issues={issues} />
          </FormSection>
          <FormSection id="features" title={t("features.title")} description={t("features.body")}>
            <PlanFeatures draft={draft} onChange={setDraft} issues={issues} />
          </FormSection>
          {creditsOn ? (
            <FormSection id="credits" title={t("credits.title")} description={t("credits.body")}>
              <PlanCredits draft={draft} onChange={setDraft} issues={issues} />
            </FormSection>
          ) : null}
          {plan !== null ? (
            <FormSection id="prices" title={t("prices.title")}>
              <PricesSection
                plan={plan}
                currency={currency}
                can={{ create: can.priceCreate, update: can.priceUpdate }}
              />
            </FormSection>
          ) : withPrice ? (
            <FormSection
              id="prices"
              title={t("prices.firstTitle")}
              description={t("prices.firstBody")}
            >
              <PriceFields
                draft={firstPrice}
                onChange={setFirstPrice}
                issues={priceIssues}
                currency={currency}
                idPrefix="first-price"
              />
            </FormSection>
          ) : null}
        </div>
        <aside
          aria-label={t("preview.title")}
          className="flex min-w-0 flex-col gap-3 lg:sticky lg:top-4"
        >
          <div className="flex flex-col gap-0.5">
            <span className="text-sm font-semibold">{t("preview.title")}</span>
            <span className="text-[13px] text-muted">{t("preview.hint")}</span>
          </div>
          <PriceCard
            plan={preview}
            price={previewPrice}
            featured={false}
            trial={trialNote(previewPrice, trialMode, new Date())}
            action={
              <Button variant="secondary" size="lg" className="w-full" disabled>
                {previewPrice !== null && previewPrice.trialDays > 0
                  ? t("preview.cta.trial")
                  : t("preview.cta.choose")}
              </Button>
            }
          />
        </aside>
      </div>
      <div className="sticky bottom-3 z-20 flex justify-end gap-3 rounded-lg border border-border bg-surface p-3 shadow-card max-md:bottom-20">
        <Button asChild variant="secondary">
          <Link href="/platform/plans">{t("cancel")}</Link>
        </Button>
        <Button variant="primary" loading={pending} disabled={readOnly} onClick={save}>
          {creating ? t("create") : t("save")}
        </Button>
      </div>
    </div>
  );
}
