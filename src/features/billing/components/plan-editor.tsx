"use client";

import Link from "@/components/ui/link";
import { useLocale, useTranslations } from "next-intl";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { Button, InlineAlert, TranslationsField, toast } from "@/components/ui";
import type { ApiIssue } from "@/lib/api-error";
import { useErrorText } from "@/lib/api-error/use-error-text";
import type { TrialPaymentMethod } from "@/lib/capabilities";
import {
  textsIn,
  translationsDraft,
  translationsPatch,
  type TranslationsDraft,
} from "@/lib/i18n/translations";
import { savePlanAction, savePriceAction } from "../actions/plans";
import { DEFAULT_CURRENCY, decimalSeparator, minorDigits } from "../money";
import { planMoney, type AiPlanPiece, type MarginsView } from "../plan-ai";
import {
  EMPTY_DRAFT,
  EMPTY_PRICE,
  checkPrice,
  draftIssues,
  draftOf,
  LIMIT_MAX,
  isAgencyPlan,
  previewOf,
  readerTexts,
  readWhole,
  type PlanDraft,
  type PriceDraft,
} from "../plan-draft";
import { namesOf, type PlanOptions } from "../plan-options";
import type { PlanView } from "../plan-rules";
import { EMPTY_TERMS, termPrices, termsWrong } from "../term-rules";
import { keepUnsold } from "../unsold-price";
import type { SeatPricing } from "./charge-field";
import { FormSection } from "./form-section";
import { PlanAi } from "./plan-ai";
import { PlanBasics } from "./plan-basics";
import { PlanCredits } from "./plan-credits";
import { PlanFeatures } from "./plan-features";
import { PlanLimits } from "./plan-limits";
import { PlanPreview } from "./plan-preview";
import { PriceFields } from "./price-fields";
import { PricesSection } from "./prices-section";
import { TermFields } from "./term-fields";
import { UnsoldNotice } from "./unsold-notice";
import { addPrices } from "./use-add-prices";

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
  ai,
  seats,
  agencies,
  options,
  languages,
  can,
}: {
  /** `null`: a new plan. */
  plan: PlanView | null;
  trialMode: TrialPaymentMethod;
  /** The module credits is on: the plan can give credits each period. */
  creditsOn: boolean;
  /** The module ai is on: the section "Artificial intelligence" (`null`: it is off). */
  ai: { pieces: readonly AiPlanPiece[]; ragOn: boolean; margins: MarginsView | null } | null;
  seats: SeatPricing;
  /** The app has agencies: a plan can give workspaces for their clients. */
  agencies: boolean;
  /** What a plan can include, by name: the lists of the sections. */
  options: PlanOptions;
  /** The active languages of the platform: the name and the description can be written in each one. */
  languages: readonly string[];
  can: EditorPermissions;
}) {
  const t = useTranslations("billing.editor");
  const words = useTranslations("ui.translations");
  const errors = useErrorText();
  const locale = useLocale();
  const router = useRouter();
  const creating = plan === null;
  const [draft, setDraft] = useState<PlanDraft>(plan === null ? EMPTY_DRAFT : draftOf(plan));
  const saved = plan?.translations ?? {};
  const [texts, setTexts] = useState<TranslationsDraft>(translationsDraft(saved, languages));
  const [firstPrice, setFirstPrice] = useState<PriceDraft>(EMPTY_PRICE);
  const [terms, setTerms] = useState(EMPTY_TERMS);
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
  const first = typed?.ok === true ? [typed.preview] : [];
  const sold = plan?.prices ?? first;
  const discounts = termPrices({ prices: sold }, terms);
  // The card as a visitor of this language reads it
  const preview = previewOf(
    readerTexts(draft, textsIn(texts, locale)),
    plan?.prices ?? [...first, ...discounts],
    currency,
    namesOf(options),
  );
  const people = readWhole(draft.members, 1, LIMIT_MAX);

  const save = () => {
    setNotice(undefined);
    const found = draftIssues(draft, creating);
    const priceCheck = wantsPrice ? checkPrice(firstPrice, priceContext) : null;
    setIssues(found);
    setPriceIssues(priceCheck !== null && !priceCheck.ok ? priceCheck.issues : []);
    if (found.length > 0 || (priceCheck !== null && !priceCheck.ok)) return;
    // In a plan that exists the discounts have a button of their own
    if (creating && termsWrong(terms)) return;
    startTransition(async () => {
      const result = await savePlanAction(
        plan?.id ?? null,
        draft,
        translationsPatch(saved, texts) ?? null,
      );
      if (result.ok !== true || result.plan === undefined) {
        const view = result.view ?? { kind: "unavailable" as const };
        setIssues(view.issues ?? []);
        if (view.reason === "plan_code_taken") setIssues([{ field: "code", code: "duplicate" }]);
        setNotice(errors.text(view));
        return;
      }
      if (priceCheck?.ok === true) {
        const added = await savePriceAction(result.plan.id, null, firstPrice, currency);
        const refused =
          added.ok === true
            ? await addPrices(result.plan.id, discounts, decimalSeparator(locale))
            : { price: priceCheck.preview, view: added.view ?? { kind: "unavailable" as const } };
        if (refused !== null) {
          // The plan exists now: its own page says what was refused and why, and a price can be added again there
          const prices = [priceCheck.preview, ...discounts];
          keepUnsold({ planId: result.plan.id, prices, refused });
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
      {plan === null ? null : <UnsoldNotice plan={plan} />}
      {notice === undefined ? null : <InlineAlert tone="danger">{notice}</InlineAlert>}
      {readOnly ? <InlineAlert tone="info">{t("readOnly")}</InlineAlert> : null}
      <div className="grid items-start gap-5 lg:grid-cols-[minmax(0,1fr)_340px]">
        <div className="flex min-w-0 flex-col gap-4">
          <FormSection id="basics" title={t("basics.title")}>
            <PlanBasics draft={draft} onChange={setDraft} issues={issues} creating={creating} />
          </FormSection>
          {languages.length < 2 ? null : (
            <FormSection id="translations" title={words("title")} description={words("hint")}>
              <TranslationsField
                heading={false}
                languages={languages}
                value={texts}
                onChange={setTexts}
                original={{ name: draft.name, description: draft.description }}
              />
            </FormSection>
          )}
          <FormSection id="limits" title={t("limits.title")} description={t("limits.body")}>
            <PlanLimits
              draft={draft}
              onChange={setDraft}
              issues={issues}
              shows={{ people: seats === "on", agencies }}
              options={options}
            />
          </FormSection>
          <FormSection id="features" title={t("features.title")} description={t("features.body")}>
            <PlanFeatures draft={draft} onChange={setDraft} issues={issues} options={options} />
          </FormSection>
          {ai === null ? null : (
            <FormSection id="ai" title={t("ai.title")} description={t("ai.body")}>
              <PlanAi
                ai={draft.ai}
                onChange={(next) => {
                  setDraft({ ...draft, ai: next });
                }}
                issues={issues}
                pieces={ai.pieces}
                creditsOn={creditsOn}
                ragOn={ai.ragOn}
                margins={ai.margins}
                money={planMoney(sold, discounts, ai.margins?.plan ?? null)}
              />
            </FormSection>
          )}
          {creditsOn ? (
            <FormSection id="credits" title={t("credits.title")} description={t("credits.body")}>
              <PlanCredits draft={draft} onChange={setDraft} issues={issues} options={options} />
            </FormSection>
          ) : null}
          {plan !== null ? (
            <FormSection id="prices" title={t("prices.title")}>
              <PricesSection
                plan={plan}
                currency={currency}
                seats={seats}
                terms={terms}
                onTerms={setTerms}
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
                seats={seats}
                agency={isAgencyPlan(preview.limits)}
                people={people}
                idPrefix="first-price"
              />
              <TermFields plan={{ prices: first }} value={terms} onChange={setTerms} />
            </FormSection>
          ) : null}
        </div>
        <PlanPreview plan={preview} trialMode={trialMode} />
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
