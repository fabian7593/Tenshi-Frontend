"use client";

import { useFormatter, useLocale, useTranslations } from "next-intl";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, useTransition } from "react";
import { Button, Dialog, Skeleton, toast } from "@/components/ui";
import { useErrorText } from "@/lib/api-error/use-error-text";
import { changeSeatsAction, quoteSeatsAction } from "../actions/seats";
import { quoteAction, type ChangeQuote } from "../change-rules";
import type { CheckoutRequest } from "../checkout-rules";
import { CheckoutLink } from "./checkout-link";
import { formatMoney } from "../money";
import type { PlanOver } from "../plan-fit-rules";
import { minSeats, seatSummaryOf, type SeatUse } from "../seat-rules";
import type { QuoteState } from "../state";
import type { SubscriptionPriceView } from "../subscription-rules";
import { OverNotice } from "./over-notice";
import { PeopleField } from "./seat-picker";
import { useSeatPrice } from "./use-seat-price";

/** The quote waits this long after the last press, so holding the plus button asks once. */
const QUOTE_DELAY_MS = 250;

/**
 * Changes how many seats the company pays. One control and one sentence: what is paid today, until when, and what comes
 * after, with the numbers of the backend (`GET /me/subscription/seats/quote`). More seats that cost something lead to the
 * checkout; fewer wait for the end of the period and are confirmed here. The control does not go below the people there
 * are now and says why; if somebody came in meanwhile the backend refuses and the dialog says how many are over.
 */
export function SeatsDialog({
  use,
  price,
  payable,
  from = null,
  onClose,
}: {
  use: SeatUse;
  price: SubscriptionPriceView;
  payable: boolean;
  /** Where the checkout goes back to, when the dialog was opened while inviting. */
  from?: CheckoutRequest["from"];
  onClose: () => void;
}) {
  const t = useTranslations("billing.seats");
  const change = useTranslations("billing.change");
  const errors = useErrorText();
  const router = useRouter();
  const format = useFormatter();
  const paid = use.quantity ?? 1;
  const least = minSeats(use);
  const [seats, setSeats] = useState(Math.max(paid, least));
  // The answer is kept with the number it is about: an old one is never shown for a new number
  const [answer, setAnswer] = useState<{ seats: number; state: QuoteState } | null>(null);
  const [refused, setRefused] = useState<{ view?: QuoteState["view"]; over?: PlanOver[] }>({});
  const [pending, startTransition] = useTransition();
  const key = useRef<{ seats: number; id: string } | null>(null);
  const same = seats === paid;

  useEffect(() => {
    if (same) return undefined;
    let cancelled = false;
    const timer = window.setTimeout(() => {
      void quoteSeatsAction(seats).then((state) => {
        if (!cancelled) setAnswer({ seats, state });
      });
    }, QUOTE_DELAY_MS);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [seats, same]);

  const state = !same && answer?.seats === seats ? answer.state : null;
  const quote = state?.quote;
  const over =
    refused.over ?? (quote !== undefined && quote.over.length > 0 ? quote.over : state?.over);
  const blocked = over !== undefined && over.length > 0;
  const pay = quote !== undefined && quoteAction(quote) === "pay";
  const failure = blocked ? undefined : (refused.view ?? state?.view);

  const confirm = () => {
    if (key.current?.seats !== seats) key.current = { seats, id: crypto.randomUUID() };
    const attempt = key.current.id;
    setRefused({});
    startTransition(async () => {
      const result = await changeSeatsAction(seats, attempt);
      if (result.ok !== true) {
        setRefused({ view: result.view, over: result.over });
        return;
      }
      toast({
        title:
          result.scheduled === true && result.effectiveAt !== undefined
            ? t("dialog.doneLater", {
                seats,
                date: format.dateTime(new Date(result.effectiveAt), { dateStyle: "long" }),
              })
            : t("dialog.doneNow", { seats }),
        tone: "success",
      });
      onClose();
      router.refresh();
    });
  };

  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open) onClose();
      }}
      title={t("change")}
      description={t("dialog.body")}
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            {change("cancel")}
          </Button>
          {pay && payable && !blocked ? (
            <Button asChild variant="primary">
              <CheckoutLink
                request={{ kind: "seats", planCode: null, priceId: null, seats, from }}
                data-testid="seats-pay"
              >
                {t("dialog.toPay")}
              </CheckoutLink>
            </Button>
          ) : (
            <Button
              variant="primary"
              loading={pending}
              disabled={quote === undefined || pay || blocked}
              onClick={confirm}
              data-testid="seats-confirm"
            >
              {t("dialog.confirm")}
            </Button>
          )}
        </>
      }
    >
      <div className="flex flex-col gap-3">
        <PeopleField
          value={seats}
          min={least}
          disabled={pending}
          onChange={(next) => {
            setRefused({});
            setSeats(next);
          }}
        />
        {seats <= least && least > 1 ? (
          <p className="m-0 text-[13px] text-muted" data-testid="seat-min">
            {t("min", { min: least })}
          </p>
        ) : null}
        <div
          className="min-h-[4.5rem] text-sm"
          aria-live="polite"
          data-testid="seats-quote"
          data-state={same ? "same" : state === null ? "loading" : quote ? "ready" : "failed"}
        >
          {same ? (
            <p className="m-0 text-muted">{t("dialog.now")}</p>
          ) : state === null ? (
            <div className="flex flex-col gap-2" role="status" aria-label={t("dialog.loading")}>
              <Skeleton className="h-4 w-full" />
              <Skeleton className="h-4 w-2/3" />
            </div>
          ) : quote === undefined || blocked ? null : (
            <SeatSentence quote={quote} price={price} />
          )}
          {pay && !payable && !blocked ? (
            <p className="m-0 mt-2 text-muted">{change("payUnavailable")}</p>
          ) : null}
        </div>
      </div>
      {blocked ? <OverNotice planName="" over={over} seats={seats} live /> : null}
      {failure === undefined ? null : (
        <p role="alert" className="m-0 text-[13px] font-medium text-danger">
          {errors.text(failure)}
        </p>
      )}
    </Dialog>
  );
}

/** What the change does, in one sentence with the amounts and the dates of the backend. */
function SeatSentence({ quote, price }: { quote: ChangeQuote; price: SubscriptionPriceView }) {
  const t = useTranslations("billing.seats.dialog");
  const locale = useLocale();
  const format = useFormatter();
  const seatPrice = useSeatPrice(price);
  const day = (iso: string) => format.dateTime(new Date(iso), { dateStyle: "long" });
  const summary = seatSummaryOf(quote);
  const seats = quote.toQuantity ?? 0;
  const then = seatPrice(quote.newAmount, quote.currency);
  const end = day(quote.addedSeatsUntil ?? quote.newPeriodEnd);
  const text =
    summary.kind === "moreNow"
      ? t("moreNow", {
          amount: formatMoney(quote.chargeNow, quote.currency, locale),
          added: summary.added,
          date: end,
          price: then,
        })
      : summary.kind === "moreFree"
        ? t("moreFree", { seats, date: end, price: then })
        : summary.kind === "lessLater"
          ? t("lessLater", { seats, date: day(quote.effectiveAt), price: then })
          : t("lessNow", { seats, date: end, price: then });
  return <p className="m-0">{text}</p>;
}
