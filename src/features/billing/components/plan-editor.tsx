"use client";

import Link from "next/link";
import { useLocale, useTranslations } from "next-intl";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { Button, InlineAlert, TranslationsField, toast } from "@/components/ui";
import type { ApiIssue } from "@/lib/api-error";
import { useErrorText } from "@/lib/api-error/use-error-text";
import type { TrialPaymentMethod } from "@/lib/capabilities";
import {
  translationsDraft,
  translationsPatch,
  type TranslationsDraft,
} from "@/lib/i18n/translations";
import { savePlanAction, savePriceAction } from "../actions/plans";
import { DEFAULT_CURRENCY, decimalSeparator, minorDigits } from "../money";
import type { AiPlanPiece, MarginsView } from "../plan-ai";
import {
  EMPTY_DRAFT,
  EMPTY_PRICE,
  checkPrice,
  draftIssues,
  draftOf,
  isAgencyPlan,
  previewOf,
  type PlanDraft,
  type PriceDraft,
} from "../plan-draft";
import { priceFor, trialNote, waysOf, type PlanView } from "../plan-rules";
import type { SeatPricing } from "./charge-field";
import { FormSection } from "./form-section";
import { PlanAi } from "./plan-ai";
import { PlanBasics } from "./plan-basics";
import { PlanCredits, PlanFeatures, PlanLimits } from "./plan-limits";
import { PayWaySwitch } from "./pay-way-switch";
import { PriceCard } from "./price-card";
import { PriceFields } from "./price-fields";
import { PricesSection } from "./prices-section";
import { SeatPicker } from "./seat-picker";

/** The people the preview of a price per person starts with: enough to see the total move. */
const PREVIEW_PEOPLE = 5;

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
  const [people, setPeople] = useState(PREVIEW_PEOPLE);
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
  // The same selector as the price page, with the ways of paying of this plan
  const ways = waysOf([preview]);
  const [way, chooseWay] = useState<string | null>(null);
  const previewPrice = priceFor(preview, way);
  // The price of one period in dollars for the worst case: free without a price; a saved plan, as the backend counts it
  const main = prices[0];
  const priceUsd =
    main === undefined
      ? 0
      : ai?.margins?.plan !== null && ai?.margins?.plan !== undefined
        ? ai.margins.plan.priceUsd
        : main.currency === "USD"
          ? main.amount / 10 ** minorDigits("USD")
          : null;

  const save = () => {
    setNotice(undefined);
    const found = draftIssues(draft, creating);
    const priceCheck = wantsPrice ? checkPrice(firstPrice, priceContext) : null;
    setIssues(found);
    setPriceIssues(priceCheck !== null && !priceCheck.ok ? priceCheck.issues : []);
    if (found.length > 0 || (priceCheck !== null && !priceCheck.ok)) return;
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
                priceUsd={priceUsd}
              />
            </FormSection>
          )}
          {plan !== null ? (
            <FormSection id="prices" title={t("prices.title")}>
              <PricesSection
                plan={plan}
                currency={currency}
                seats={seats}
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
          <PayWaySwitch
            ways={ways}
            value={way ?? ways[0]?.key ?? null}
            onChange={chooseWay}
            saving={null}
          />
          <PriceCard
            plan={preview}
            price={previewPrice}
            featured={false}
            trial={trialNote(previewPrice, trialMode, new Date())}
            seats={
              previewPrice?.perSeat === true ? (
                <SeatPicker price={previewPrice} seats={people} onChange={setPeople} />
              ) : null
            }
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
