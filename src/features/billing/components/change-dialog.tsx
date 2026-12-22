"use client";

import { useFormatter, useLocale, useTranslations } from "next-intl";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, useTransition } from "react";
import {
  Button,
  DescriptionList,
  Dialog,
  Skeleton,
  toast,
  type DescriptionItem,
} from "@/components/ui";
import { useErrorText } from "@/lib/api-error/use-error-text";
import { changePlanAction, quoteChangeAction } from "../actions/subscription";
import { quoteAction, summaryOf, type ChangeQuote } from "../change-rules";
import { CheckoutLink } from "./checkout-link";
import { formatMoney, lowered } from "../money";
import type { PlanOver } from "../plan-fit-rules";
import type { QuotaNotice } from "../quota";
import type { QuoteState } from "../state";
import { LimitReached } from "./limit-reached";
import { OverNotice } from "./over-notice";

/**
 * The dialog of a change of plan. It asks the backend what the change would do (`quote`: it writes nothing) and shows it:
 * going up or down, what is charged now, the credit for the time not used, when it applies and the new dates. A change
 * that charges nothing is confirmed with one click (with an `Idempotency-Key` that stays the same on a retry); a change
 * that charges money shows the quote and leads to the checkout ("Pay"), where the person chooses how to pay. A plan that
 * does not fit what the company has (the quote's `over`, or a `409 plan_over_limit`) says what is over and offers no step.
 */
export function ChangeDialog({
  priceId,
  seats = null,
  planName,
  currentPlanCode = null,
  payable,
  onClose,
}: {
  /** The plan the company has now: the same plan at another price is a change of the billing period. */
  currentPlanCode?: string | null;
  /** There is a way to pay here: the dialog leads to the checkout. */
  payable: boolean;
  priceId: number;
  /** How many people the new price is for, only when it is per person. */
  seats?: number | null;
  planName: string;
  onClose: () => void;
}) {
  const t = useTranslations("billing.change");
  const seatText = useTranslations("billing.seats");
  const format = useFormatter();
  const locale = useLocale();
  const router = useRouter();
  const errors = useErrorText();
  const [state, setState] = useState<QuoteState | null>(null);
  const [failure, setFailure] = useState<string | undefined>(undefined);
  const [quota, setQuota] = useState<QuotaNotice | null>(null);
  const [refusedOver, setRefusedOver] = useState<readonly PlanOver[] | null>(null);
  const [pending, startTransition] = useTransition();
  // One key per attempt: the same one is sent again if the first answer was lost.
  const key = useRef<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    void quoteChangeAction(priceId, seats).then((result) => {
      if (!cancelled) setState(result);
    });
    return () => {
      cancelled = true;
    };
  }, [priceId, seats]);

  const day = (iso: string) => format.dateTime(new Date(iso), { dateStyle: "long" });
  const money = (amount: number, quote: ChangeQuote) => formatMoney(amount, quote.currency, locale);

  const confirm = () => {
    setFailure(undefined);
    key.current ??= crypto.randomUUID();
    const attempt = key.current;
    startTransition(async () => {
      const result = await changePlanAction(priceId, attempt, seats);
      if (result.ok === true) {
        toast({
          title:
            result.scheduled === true && result.effectiveAt !== undefined
              ? t("doneLater", { date: day(result.effectiveAt) })
              : t("doneNow"),
          tone: "success",
        });
        onClose();
        router.refresh();
      } else if (result.over !== undefined) setRefusedOver(result.over);
      else if (result.quota === undefined) setFailure(errors.text(result.view));
      else setQuota(result.quota);
    });
  };

  const quote = state?.quote;
  // What is over the plan: from the quote, from a refused change, or from a quote that was refused itself
  const over =
    refusedOver ??
    (quote !== undefined && quote.over.length > 0 ? quote.over : state?.over) ??
    null;
  const blocked = over !== null && over.length > 0;
  const items: DescriptionItem[] =
    quote === undefined
      ? []
      : [
          ...(quote.toQuantity === null
            ? []
            : [
                {
                  label: seatText("label"),
                  value: seatText("total", {
                    seats: quote.toQuantity,
                    price: money(quote.newAmount, quote),
                  }),
                },
              ]),
          { label: t("chargeNow"), value: money(quote.chargeNow, quote) },
          ...(quote.credit > 0
            ? [{ label: t("credit"), value: lowered(money(quote.credit, quote)) }]
            : []),
          {
            label: t("applies"),
            value:
              quote.applies === "now"
                ? t("appliesNow")
                : t("appliesOn", { date: day(quote.effectiveAt) }),
          },
          {
            label: t("newPeriod"),
            value: t("newPeriodRange", {
              start: day(quote.newPeriodStart),
              end: day(quote.newPeriodEnd),
            }),
          },
        ];
  const pay = quote !== undefined && quoteAction(quote) === "pay";

  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open) onClose();
      }}
      title={
        quote !== undefined && quote.toPlanCode === currentPlanCode
          ? t("titlePeriod", { name: planName })
          : t("title", { name: planName })
      }
      description={
        quote === undefined || blocked ? undefined : t(summaryOf(quote, currentPlanCode))
      }
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            {quote !== undefined && !blocked ? t("cancel") : t("close")}
          </Button>
          {quote !== undefined && !pay && !blocked ? (
            <Button variant="primary" loading={pending} onClick={confirm}>
              {t("confirm")}
            </Button>
          ) : null}
          {quote !== undefined && pay && payable && !blocked ? (
            <Button asChild variant="primary">
              <CheckoutLink
                request={{ kind: "change", planCode: null, priceId, seats }}
                data-testid="change-pay"
              >
                {t("pay")}
              </CheckoutLink>
            </Button>
          ) : null}
        </>
      }
    >
      <div
        data-testid="change-quote"
        data-state={state === null ? "loading" : quote ? "ready" : "failed"}
      >
        {state === null ? (
          <div className="flex flex-col gap-2" role="status" aria-label={t("loading")}>
            <Skeleton className="h-5 w-2/3" />
            <Skeleton className="h-5 w-1/2" />
          </div>
        ) : quote === undefined ? (
          blocked ? null : state.quota === undefined ? (
            <p role="alert" className="m-0 text-sm font-medium text-danger">
              {errors.text(state.view)}
            </p>
          ) : (
            <LimitReached notice={state.quota} canChange={false} />
          )
        ) : blocked ? null : (
          <div className="flex flex-col gap-3">
            <DescriptionList items={items} />
            <p className="m-0 text-sm text-muted">
              {pay ? (payable ? t("payNext") : t("payUnavailable")) : t("nothingCharged")}
            </p>
          </div>
        )}
      </div>
      {blocked ? <OverNotice planName={planName} over={over} live /> : null}
      {quota === null ? null : <LimitReached notice={quota} canChange={false} />}
      {failure === undefined ? null : (
        <p role="alert" className="m-0 text-[13px] font-medium text-danger">
          {failure}
        </p>
      )}
    </Dialog>
  );
}
