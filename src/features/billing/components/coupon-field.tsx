"use client";

import { Tag, X } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { useRouter, useSearchParams } from "next/navigation";
import { useState, useTransition } from "react";
import { Button, Field, Input } from "@/components/ui";
import { quoteCouponAction, redeemCouponAction } from "../actions/coupons";
import { cleanCouponCode, type AppliedCoupon, type CouponProblem } from "../coupon-rules";
import { formatMoney } from "../money";
import type { CouponState } from "../state";
import { useFieldHelp } from "./use-field-help";

/**
 * "Have a coupon?" at the checkout. The backend says whether the code is good, and then the PAGE is asked again, so the
 * order, its total and the button always say the same. On a purchase the code stays in the address and goes with the
 * payment (the backend redeems it there, once). On the next period it is redeemed at once, as the page of coupons does:
 * it is then a coupon of the account, and the total of the backend already has it.
 */
export function CouponField({
  priceId,
  seats = null,
  applied,
  found = null,
  redeems = false,
  disabled,
}: {
  priceId: number;
  /** The seats of the order, only for a price per person. */
  seats?: number | null;
  /** The coupon the order already has, or `null`. */
  applied: AppliedCoupon | null;
  /** What was wrong with the coupon of the address. */
  found?: CouponProblem | null;
  /** The next period: the coupon is redeemed when it is applied. */
  redeems?: boolean;
  disabled: boolean;
}) {
  const t = useTranslations("billing.checkout.coupon");
  const help = useFieldHelp("checkout");
  const locale = useLocale();
  const router = useRouter();
  const address = useSearchParams();
  const [open, setOpen] = useState(found !== null);
  const [text, setText] = useState("");
  const [problem, setProblem] = useState<CouponProblem | null>(found);
  const [pending, startTransition] = useTransition();

  /** The same address with this coupon, or with none: the server quotes the order again. */
  const goWith = (code: string | null) => {
    const next = new URLSearchParams(address);
    if (code === null) next.delete("coupon");
    else next.set("coupon", code);
    router.replace(`?${next.toString()}`, { scroll: false });
  };

  const apply = () => {
    if (pending) return;
    if (cleanCouponCode(text) === null) {
      setProblem("invalid");
      return;
    }
    setProblem(null);
    startTransition(async () => {
      let answer: CouponState;
      try {
        answer = await quoteCouponAction(priceId, text, seats);
        if (answer.code !== undefined && redeems) {
          const redeemed = await redeemCouponAction(answer.code, crypto.randomUUID());
          if (redeemed.ok !== true) answer = { problem: redeemed.problem ?? "unavailable" };
        }
      } catch {
        answer = { problem: "unavailable" };
        // The answer was lost, not necessarily the coupon: the page says what the account has now
        if (redeems) router.refresh();
      }
      const { code } = answer;
      if (code === undefined) setProblem(answer.problem ?? "unavailable");
      // A redeemed coupon already drew the page again
      else if (!redeems)
        startTransition(() => {
          goWith(code);
        });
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
            loading={pending}
            disabled={disabled}
            onClick={() => {
              setText("");
              startTransition(() => {
                goWith(null);
              });
            }}
            data-testid="coupon-remove"
          >
            <X aria-hidden="true" />
            {t("remove")}
          </Button>
        </div>
        {applied.quote === null ? null : (
          <p className="m-0 text-muted" data-testid="coupon-discount">
            {t("discount", {
              amount: formatMoney(applied.quote.discountAmount, applied.quote.currency, locale),
              charges: applied.quote.discount.charges ?? 0,
              duration: applied.quote.discount.duration,
            })}
          </p>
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
      <Field
        label={t("label")}
        {...help("coupon", t("label"))}
        hint={redeems ? t("redeemNote") : undefined}
        error={problem === null ? undefined : t(`problem.${problem}`)}
      >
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
