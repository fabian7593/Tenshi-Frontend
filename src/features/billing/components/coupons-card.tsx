"use client";

import { Tag } from "lucide-react";
import { useFormatter, useLocale, useTranslations } from "next-intl";
import { useRouter } from "next/navigation";
import { useRef, useState, useTransition } from "react";
import {
  Badge,
  Button,
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  Field,
  Input,
} from "@/components/ui";
import { redeemCouponAction } from "../actions/coupons";
import { cleanCouponCode, type CouponProblem } from "../coupon-rules";
import type { RedeemedCoupon } from "../dal/coupons";
import { formatMoney } from "../money";
import { useFieldHelp } from "./use-field-help";

/** What a coupon takes off, in words ("20 % off", "$5.00 off"): the numbers are the backend's. */
function useOffText() {
  const t = useTranslations("billing.coupons");
  const locale = useLocale();
  return (coupon: RedeemedCoupon): string => {
    if (coupon.discountType === "percent" && coupon.percentOff !== null)
      return t("off.percent", { percent: coupon.percentOff });
    if (coupon.amountOff !== null && coupon.currency !== null)
      return t("off.amount", { amount: formatMoney(coupon.amountOff, coupon.currency, locale) });
    return t("off.unknown");
  };
}

/** The plans a limited coupon is for, by the name they are sold with (`null`: it is good for everything). */
function useLimitText(planNames: Readonly<Record<string, string>>) {
  const t = useTranslations("billing.coupons");
  const format = useFormatter();
  return (coupon: RedeemedCoupon): string | null => {
    if (coupon.limitedToPlans === null) return null;
    const names = coupon.limitedToPlans.flatMap((code) => planNames[code] ?? []);
    return names.length === 0
      ? t("limitedToSome")
      : t("limited", { plans: format.list(names, { type: "conjunction" }) });
  };
}

/**
 * The coupons of the company and the field to redeem one on its own. The same `Idempotency-Key` is kept while no clear
 * answer came back, so pressing again never redeems twice; a new code or a clear answer takes a new one.
 */
export function CouponsCard({
  coupons,
  planNames,
  byProvider = false,
}: {
  coupons: readonly RedeemedCoupon[];
  /** The plans on sale: code and name. */
  planNames: Readonly<Record<string, string>>;
  /** The provider charges the plan at its full price: with a coupon it stops, and the person pays the lower amount. */
  byProvider?: boolean;
}) {
  const t = useTranslations("billing.coupons");
  const problems = useTranslations("billing.checkout.coupon.problem");
  const help = useFieldHelp("checkout");
  const router = useRouter();
  const off = useOffText();
  const limits = useLimitText(planNames);
  const [code, setCode] = useState("");
  const [problem, setProblem] = useState<CouponProblem | null>(null);
  const [done, setDone] = useState(false);
  const [pending, startTransition] = useTransition();
  const key = useRef<{ code: string; key: string } | null>(null);

  const redeem = () => {
    if (pending) return;
    setDone(false);
    const clean = cleanCouponCode(code);
    if (clean === null) {
      setProblem("invalid");
      return;
    }
    setProblem(null);
    if (key.current === null || key.current.code !== clean)
      key.current = { code: clean, key: crypto.randomUUID() };
    const sent = key.current;
    startTransition(async () => {
      let answer: Awaited<ReturnType<typeof redeemCouponAction>>;
      try {
        answer = await redeemCouponAction(sent.code, sent.key);
      } catch {
        // No answer: the key stays, so pressing again cannot redeem it twice
        setProblem("unavailable");
        return;
      }
      key.current = null;
      if (answer.ok === true) {
        setCode("");
        setDone(true);
        router.refresh();
      } else setProblem(answer.problem ?? "unavailable");
    });
  };

  return (
    <Card data-testid="coupons-card">
      <CardHeader>
        <CardTitle>{t("title")}</CardTitle>
      </CardHeader>
      <CardContent className="flex flex-col gap-4">
        <p className="m-0 text-sm text-muted">{t("description")}</p>
        {byProvider ? (
          <p className="m-0 text-sm" data-testid="coupons-by-provider">
            {t("byProvider")}
          </p>
        ) : null}
        {coupons.length === 0 ? (
          <p className="m-0 text-sm" data-testid="coupons-empty">
            {t("empty")}
          </p>
        ) : (
          <ul className="m-0 flex list-none flex-col gap-2 p-0">
            {coupons.map((coupon) => (
              <li
                key={coupon.id}
                className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-border bg-surface-2 px-3.5 py-2.5 text-sm"
                data-testid="coupon-item"
              >
                <span className="flex flex-wrap items-center gap-2">
                  <Tag aria-hidden="true" className="size-4 text-muted" />
                  <span className="font-semibold">{coupon.code}</span>
                  <span className="text-muted">{off(coupon)}</span>
                  {coupon.limitedToPlans === null ? null : (
                    <span className="text-muted" data-testid="coupon-limits">
                      {limits(coupon)}
                    </span>
                  )}
                </span>
                <Badge tone={coupon.status === "active" ? "success" : "neutral"}>
                  {t(`status.${coupon.status}`)}
                </Badge>
              </li>
            ))}
          </ul>
        )}
        <form
          className="flex flex-col gap-3"
          onSubmit={(event) => {
            event.preventDefault();
            redeem();
          }}
          noValidate
        >
          <Field
            label={t("label")}
            {...help("coupon", t("label"))}
            error={problem === null ? undefined : problems(problem)}
            hint={t("hint")}
          >
            {(control) => (
              <Input
                {...control}
                value={code}
                onChange={(event) => {
                  setCode(event.target.value);
                  setProblem(null);
                  setDone(false);
                }}
                autoComplete="off"
                autoCapitalize="characters"
                spellCheck={false}
                maxLength={64}
                disabled={pending}
                data-testid="redeem-input"
              />
            )}
          </Field>
          <div className="flex items-center gap-3">
            <Button type="submit" variant="secondary" loading={pending} data-testid="redeem-submit">
              {t("redeem")}
            </Button>
            {done ? (
              <span
                role="status"
                className="text-[13px] font-medium text-success"
                data-testid="redeem-done"
              >
                {t("done")}
              </span>
            ) : null}
          </div>
        </form>
      </CardContent>
    </Card>
  );
}
