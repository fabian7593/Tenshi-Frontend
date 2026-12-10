"use client";

import { Tag, X } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { useState, useTransition } from "react";
import { Button, Field, Input } from "@/components/ui";
import { quoteCouponAction } from "../actions/coupons";
import { cleanCouponCode, type CouponProblem, type CouponQuote } from "../coupon-rules";
import { formatMoney } from "../money";

/**
 * "Have a coupon?" at the checkout. It asks the backend what the code does (`GET /me/coupons/quote`) and writes what the
 * backend answers: the discount and the first charge. The web never works a discount out. The coupon is not redeemed here:
 * it goes with the payment (`coupon_code`), and the backend redeems it once, with the key of the attempt.
 */
export function CouponField({
  priceId,
  seats = null,
  applied,
  onApplied,
  disabled,
  showTotal,
}: {
  priceId: number;
  /** The seats of the order, only for a price per person. */
  seats?: number | null;
  /** The quote in force, or `null`. */
  applied: CouponQuote | null;
  onApplied: (quote: CouponQuote | null) => void;
  disabled: boolean;
  /** The quote says the first charge: the next period of a renewal also has a credit the quote does not know. */
  showTotal: boolean;
}) {
  const t = useTranslations("billing.checkout.coupon");
  const locale = useLocale();
  const [open, setOpen] = useState(false);
  const [text, setText] = useState("");
  const [problem, setProblem] = useState<CouponProblem | null>(null);
  const [pending, startTransition] = useTransition();
  const money = (minor: number, currency: string) => formatMoney(minor, currency, locale);

  const apply = () => {
    if (pending) return;
    if (cleanCouponCode(text) === null) {
      setProblem("invalid");
      return;
    }
    setProblem(null);
    startTransition(async () => {
      let answer: Awaited<ReturnType<typeof quoteCouponAction>>;
      try {
        answer = await quoteCouponAction(priceId, text, seats);
      } catch {
        answer = { problem: "unavailable" };
      }
      if (answer.quote !== undefined) onApplied(answer.quote);
      else setProblem(answer.problem ?? "unavailable");
    });
  };

  if (applied !== null) {
    return (
      <div
        className="flex flex-col gap-2 rounded-md border border-border bg-surface-2 p-3.5 text-sm"
        data-testid="coupon-applied"
      >
        <div className="flex items-center justify-between gap-3">
          <span className="inline-flex min-w-0 items-center gap-2 font-semibold">
            <Tag aria-hidden="true" className="size-4 shrink-0 text-accent" />
            <span className="truncate">{t("applied", { code: applied.code })}</span>
          </span>
          <Button
            variant="ghost"
            size="sm"
            disabled={disabled}
            onClick={() => {
              onApplied(null);
              setText("");
            }}
            data-testid="coupon-remove"
          >
            <X aria-hidden="true" />
            {t("remove")}
          </Button>
        </div>
        <p className="m-0 text-muted" data-testid="coupon-discount">
          {t("discount", {
            amount: money(applied.discountAmount, applied.currency),
            charges: applied.discount.charges ?? 0,
            duration: applied.discount.duration,
          })}
        </p>
        {showTotal ? (
          <p className="m-0 font-semibold" data-testid="coupon-total">
            {t("total", { amount: money(applied.total, applied.currency) })}
          </p>
        ) : (
          <p className="m-0 text-muted">{t("renewNote")}</p>
        )}
      </div>
    );
  }

  if (!open) {
    return (
      <Button
        variant="ghost"
        size="sm"
        className="self-start"
        disabled={disabled}
        onClick={() => {
          setOpen(true);
        }}
        data-testid="coupon-open"
      >
        <Tag aria-hidden="true" />
        {t("have")}
      </Button>
    );
  }

  return (
    <div className="flex flex-col gap-2" data-testid="coupon-form">
      <Field label={t("label")} error={problem === null ? undefined : t(`problem.${problem}`)}>
        {(control) => (
          <div className="flex items-stretch gap-2">
            <Input
              {...control}
              value={text}
              autoComplete="off"
              autoCapitalize="characters"
              spellCheck={false}
              maxLength={40}
              disabled={disabled || pending}
              invalid={problem !== null}
              onChange={(event) => {
                setText(event.target.value);
                setProblem(null);
              }}
              onKeyDown={(event) => {
                if (event.key === "Enter") {
                  event.preventDefault();
                  apply();
                }
              }}
              data-testid="coupon-input"
            />
            <Button
              variant="secondary"
              loading={pending}
              disabled={disabled || text.trim() === ""}
              onClick={apply}
              data-testid="coupon-apply"
            >
              {t("apply")}
            </Button>
          </div>
        )}
      </Field>
    </div>
  );
}
