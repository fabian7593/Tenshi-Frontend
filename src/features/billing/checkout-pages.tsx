import { getLocale, getTranslations } from "next-intl/server";
import { notFound, redirect } from "next/navigation";
import { ArrowLeft, SearchX } from "lucide-react";
import Link from "next/link";
import { Button, EmptyState, InlineAlert, LoadError, PageHeader } from "@/components/ui";
import { loadBilling } from "@/features/auth/server";
import { NoAccess, pageCrumbs } from "@/features/home";
import { hasModule } from "@/lib/session";
import { legalLinksHere } from "@/features/legal/server";
import { getConfig } from "@/lib/config/server";
import { frontendConfig } from "../../../tenshi-web.config";
import { canManageBilling } from "./access";
import { getChangeQuote, getMySubscription, getSeatsQuote } from "./dal/subscription";
import { findPaymentByReference } from "./dal/payments";
import { findPackOnSale } from "./dal/pack-order";
import { loadPublicPlans } from "./dal/plans";
import { CheckoutForm } from "./components/checkout-form";
import { CheckoutOrder } from "./components/checkout-order";
import { ReturnStatus } from "./components/return-status";
import {
  findPrice,
  orderOfChange,
  orderOfPack,
  orderOfPrice,
  orderOfRenewal,
  orderOfSeats,
  parseCheckoutRequest,
  type OrderView,
} from "./checkout-rules";
import { formatMoney } from "./money";
import { proofLimitsOf } from "./proof-rules";
import { methodsOf } from "./provider-adapters";
import { startingSeats } from "./seat-rules";
import { giftOf, startedJustNow, stateOf } from "./subscription-rules";
import { isReference, returnParamsOf } from "./return-rules";
import { openBillingPage } from "./subscription-pages";

type Params = Record<string, string | string[] | undefined>;
const first = (value: string | string[] | undefined): string | undefined =>
  Array.isArray(value) ? value[0] : value;

/**
 * `/billing/checkout`: the one screen that charges. It exists only where the backend has billing AND payments (a backend
 * with no provider on answers 404, like a backend with no billing). What it shows comes from the backend: the plan and
 * price from the public list, the quote of a change, the price now paid; the methods from `payment_providers`.
 */
export async function CheckoutPage({ searchParams }: { searchParams: Promise<Params> }) {
  const { access } = await openBillingPage();
  if (access === null) return <NoAccess />;
  const params = await searchParams;
  const request = parseCheckoutRequest(params);
  if (request === null) return redirect("/billing/plans");

  const [t, locale, catalog, mine] = await Promise.all([
    getTranslations("billing.checkout"),
    getLocale(),
    loadPublicPlans(),
    getMySubscription(access.session),
  ]);
  if (!catalog.ok || !mine.ok) return <LoadError />;
  // No payment provider on: there is nothing to pay with, so there is no checkout
  if (catalog.value.providers.length === 0) notFound();
  const plans = catalog.value.plans;

  // A plan is BOUGHT only by someone with no live subscription; one who has it changes plan (the plans page knows how)
  const current = mine.value.subscription;
  const live =
    current !== null && stateOf(current) !== "canceled" && stateOf(current) !== "expired";
  // (except for the two minutes after one started: paying refreshes this page, and the person must still see the
  // «Payment confirmed» screen of the payment that just started the subscription)
  const justStarted = current !== null && startedJustNow(current);
  // A plan the platform gave is not bought: any plan can be, and it takes the place of the gift
  const gift = giftOf(current) !== null;
  if (request.kind === "buy" && live && !gift && !justStarted) return redirect("/billing/plans");

  let order: OrderView | null = null;
  let seats: number | null = request.seats ?? null;
  if (request.kind === "pack") {
    // A pack of credits: the module must be on, and the pack must still be on sale
    if (!hasModule(access.context, "credits")) notFound();
    const pack =
      request.priceId === null ? null : await findPackOnSale(access.session, request.priceId);
    if (pack === null || !pack.ok) return <LoadError />;
    if (pack.value !== null) order = orderOfPack(pack.value);
    if (order === null) return redirect("/credits");
  } else if (request.kind === "buy" || request.kind === "trial") {
    const found = findPrice(plans, request);
    if (found !== null) {
      const trialOk = found.price.trialDays > 0 && mine.value.trialAvailable;
      if (request.kind === "buy" || trialOk) {
        // A price per person is bought for the number chosen, and never for fewer than the people there are now
        seats = found.price.perSeat ? startingSeats(request.seats, mine.value.seats) : null;
        order = orderOfPrice(request.kind, found.plan, found.price, new Date(), seats ?? 1);
      }
    }
  } else if (request.kind === "seats" && request.seats != null) {
    const quote = await getSeatsQuote(access.session, request.seats);
    // Only more seats that cost something are paid here; the rest is confirmed in the dialog of the seats
    if (quote.ok && quote.value.chargeNow > 0) order = orderOfSeats(mine.value, quote.value);
  } else if (request.kind === "change" && request.priceId !== null) {
    const quote = await getChangeQuote(access.session, request.priceId, seats);
    if (quote.ok && quote.value.chargeNow > 0) {
      const price = plans
        .flatMap((plan) => plan.prices)
        .find((candidate) => candidate.id === request.priceId);
      order = orderOfChange(plans, quote.value, price ?? null);
    }
  } else {
    order = orderOfRenewal(mine.value);
  }
  const invites = request.from === "invitations";
  const backHref =
    request.kind === "pack"
      ? "/credits"
      : request.kind === "seats"
        ? invites
          ? "/org/invitations"
          : "/billing"
        : request.kind === "renew"
          ? "/billing"
          : "/billing/plans";
  // Nothing to pay any more (it was paid in another tab, the price is gone): back to where it is chosen
  if (order === null) return redirect(backHref);

  const methods = methodsOf(catalog.value.providers, { savesCard: request.kind === "trial" });
  const canPay = canManageBilling(access.context);
  // A coupon is quoted against the price that is charged: the one chosen, or the one of the next period (`next_charge`)
  const couponPriceId = !frontendConfig.PAYMENTS.COUPONS
    ? null
    : request.kind === "buy"
      ? request.priceId
      : request.kind === "renew"
        ? (mine.value.subscription?.nextCharge?.priceId ?? null)
        : null;
  const amount = order.dueNow === null ? null : formatMoney(order.dueNow, order.currency, locale);
  const payLabel =
    request.kind === "trial"
      ? t("pay.trial")
      : request.kind === "renew"
        ? amount === null
          ? t("pay.renewNoAmount")
          : t("pay.renew", { amount })
        : t("pay.now", { amount: amount ?? "" });

  return (
    <>
      <PageHeader
        title={t("title")}
        description={t(`description.${request.kind}`)}
        crumbs={await pageCrumbs("/billing", t("title"))}
        actions={
          /* On a phone the breadcrumb already is the way back (the pattern of the shell): one back, not two */
          <Button asChild variant="secondary" className="max-md:hidden">
            <Link href={backHref}>
              <ArrowLeft aria-hidden="true" />
              {t("back")}
            </Link>
          </Button>
        }
      />
      <div className="grid w-full max-w-4xl gap-6 md:grid-cols-[1fr_minmax(0,24rem)]">
        <CheckoutOrder order={order} endsGift={gift && request.kind === "buy"} />
        <div className="flex flex-col gap-4">
          {!canPay ? (
            <InlineAlert tone="info">
              <p className="m-0" data-testid="checkout-read-only">
                {access.context.tenancy === "single" ? t("readOnlySingle") : t("readOnly")}
              </p>
            </InlineAlert>
          ) : methods.length === 0 ? (
            <InlineAlert tone="warning">
              <p className="m-0" data-testid="checkout-no-methods">
                {t("noMethods")}
              </p>
            </InlineAlert>
          ) : (
            <CheckoutForm
              kind={request.kind}
              planCode={request.planCode}
              priceId={request.priceId}
              seats={order.seats?.count ?? null}
              methods={methods}
              payLabel={payLabel}
              legal={await legalLinksHere()}
              couponPriceId={couponPriceId}
              reviewHours={frontendConfig.PAYMENTS.MANUAL_REVIEW_HOURS}
              proofLimits={proofLimitsOf(await loadBilling())}
            />
          )}
        </div>
      </div>
    </>
  );
}

/**
 * `/billing/return?payment=<reference>`: where a hosted checkout leaves the customer (`PAYMENTS.RETURN_URL`). It finds the
 * payment of the person by its reference and follows it until the backend says how it ended. Coming here proves nothing.
 */
export async function ReturnPage({ searchParams }: { searchParams: Promise<Params> }) {
  const { access } = await openBillingPage();
  if (access === null) return <NoAccess />;
  const params = await searchParams;
  const [t, reference] = [await getTranslations("billing.return"), first(params.payment)];
  const missing = (
    <EmptyState
      heading="h1"
      icon={SearchX}
      title={t("missing.title")}
      description={t("missing.body")}
      action={
        <Button asChild variant="secondary">
          <Link href="/billing">{t("toSubscription")}</Link>
        </Button>
      }
    />
  );
  if (!isReference(reference)) return missing;
  const found = await findPaymentByReference(access.session, reference);
  if (!found.ok) return <LoadError />;
  if (found.value === null) return missing;
  return (
    <ReturnStatus
      payment={found.value}
      returned={returnParamsOf(params)}
      waitSeconds={getConfig().paymentWaitSeconds}
    />
  );
}
