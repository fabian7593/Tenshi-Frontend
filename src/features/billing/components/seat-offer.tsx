"use client";

import { Armchair } from "lucide-react";
import { useFormatter, useLocale, useTranslations } from "next-intl";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, useTransition } from "react";
import { Button, cn, Skeleton } from "@/components/ui";
import { useErrorText } from "@/lib/api-error/use-error-text";
import { changeSeatsAction, seatOfferAction } from "../actions/seats";
import { quoteAction } from "../change-rules";
import { checkoutHref } from "../checkout-rules";
import { formatMoney } from "../money";
import type { SeatOfferView } from "../seat-rules";
import { SeatsDialog } from "./seats-dialog";
import { useSeatPrice } from "./use-seat-price";

/**
 * "All 3 seats are taken": what to do when the next person does not fit in a plan paid per person. Who manages the
 * billing buys one more seat right there, with its price (the quote of the backend), and goes on inviting; anybody else
 * reads whom to ask. With no `offer` (the sheet that a refused call opens) it asks the server for it by itself; `bare`
 * leaves out the frame and the title, which the sheet already has.
 */
export function SeatOffer({
  offer: given,
  bare = false,
}: {
  offer?: SeatOfferView;
  bare?: boolean;
}) {
  const [loaded, setLoaded] = useState<SeatOfferView | null>(null);
  const offer = given ?? loaded;
  const wanted = given === undefined;
  useEffect(() => {
    if (!wanted) return undefined;
    let cancelled = false;
    void seatOfferAction().then((next) => {
      if (!cancelled) setLoaded(next);
    });
    return () => {
      cancelled = true;
    };
  }, [wanted]);
  if (offer === null)
    return (
      <div className="flex flex-col gap-2" aria-hidden="true">
        <Skeleton className="h-5 w-1/2" />
        <Skeleton className="h-4 w-3/4" />
      </div>
    );
  return <Offer offer={offer} bare={bare} />;
}

function Offer({ offer, bare }: { offer: SeatOfferView; bare: boolean }) {
  const t = useTranslations("billing.seats");
  const change = useTranslations("billing.change");
  const errors = useErrorText();
  const router = useRouter();
  const [several, setSeveral] = useState(false);
  const [done, setDone] = useState<number | null>(null);
  const [failure, setFailure] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const key = useRef<string | null>(null);
  const { use, price, quote, canManage, payable } = offer;
  const wanted = quote?.toQuantity ?? null;

  const buy = () => {
    if (wanted === null) return;
    key.current ??= crypto.randomUUID();
    const attempt = key.current;
    setFailure(null);
    startTransition(async () => {
      const result = await changeSeatsAction(wanted, attempt);
      if (result.ok === true) {
        setDone(wanted);
        router.refresh();
      } else setFailure(errors.text(result.view));
    });
  };

  if (done !== null)
    return (
      <p role="status" className="m-0 text-sm font-semibold" data-testid="seat-offer-done">
        {t("offer.done", { seats: done })}
      </p>
    );
  return (
    <section
      className={cn(
        "flex items-start gap-3",
        !bare && "rounded-lg border border-border bg-surface p-4",
      )}
      data-testid="seat-offer"
    >
      {bare ? null : <Armchair className="mt-0.5 size-5 shrink-0 text-accent" aria-hidden="true" />}
      <div className="flex min-w-0 flex-1 flex-col gap-3">
        <div className="flex flex-col gap-1 text-sm">
          {bare ? null : (
            <h2 className="m-0 text-base font-semibold">
              {t("offer.title", { seats: use.quantity ?? use.limit ?? use.used })}
            </h2>
          )}
          <p className="m-0 text-muted">{canManage ? t("offer.body") : t("offer.ask")}</p>
          {canManage && price !== null && !price.recurring ? (
            <p className="m-0 text-muted">{t("fixed")}</p>
          ) : null}
          {quote === null || price === null ? null : <OfferPrice offer={{ quote, price }} />}
          {quote !== null && quoteAction(quote) === "pay" && !payable ? (
            <p className="m-0 text-muted">{change("payUnavailable")}</p>
          ) : null}
        </div>
        {quote === null || wanted === null ? null : (
          <div className="flex flex-wrap gap-2">
            {quoteAction(quote) === "confirm" ? (
              <Button variant="primary" loading={pending} onClick={buy} data-testid="seat-buy">
                {t("offer.buy")}
              </Button>
            ) : payable ? (
              <Button asChild variant="primary">
                <Link
                  href={checkoutHref({
                    kind: "seats",
                    planCode: null,
                    priceId: null,
                    seats: wanted,
                    from: "invitations",
                  })}
                  data-testid="seat-buy"
                >
                  {t("offer.buy")}
                </Link>
              </Button>
            ) : null}
            <Button
              variant="secondary"
              onClick={() => {
                setSeveral(true);
              }}
            >
              {t("offer.several")}
            </Button>
          </div>
        )}
        {failure === null ? null : (
          <p role="alert" className="m-0 text-[13px] font-medium text-danger">
            {failure}
          </p>
        )}
      </div>
      {several && price !== null ? (
        <SeatsDialog
          use={use}
          price={price}
          payable={payable}
          from="invitations"
          onClose={() => {
            setSeveral(false);
          }}
        />
      ) : null}
    </section>
  );
}

/** What one more seat costs: today, until when, and what all of them cost after. */
function OfferPrice({
  offer: { quote, price },
}: {
  offer: {
    quote: NonNullable<SeatOfferView["quote"]>;
    price: NonNullable<SeatOfferView["price"]>;
  };
}) {
  const t = useTranslations("billing.seats.offer");
  const locale = useLocale();
  const format = useFormatter();
  const seatPrice = useSeatPrice(price);
  const values = {
    date: format.dateTime(new Date(quote.addedSeatsUntil ?? quote.newPeriodEnd), {
      dateStyle: "long",
    }),
    price: seatPrice(quote.newAmount, quote.currency),
    seats: quote.toQuantity ?? 0,
  };
  return (
    <p className="m-0" data-testid="seat-offer-price">
      {quote.chargeNow > 0
        ? t("price", { ...values, amount: formatMoney(quote.chargeNow, quote.currency, locale) })
        : t("free", values)}
    </p>
  );
}
