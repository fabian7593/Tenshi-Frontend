import { getLocale, getTranslations } from "next-intl/server";
import { notFound, redirect } from "next/navigation";
import { ArrowLeft, SearchX } from "lucide-react";
import Link from "@/components/ui/link";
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
import { CheckoutForm, type CouponPlace } from "./components/checkout-form";
import { CheckoutOrder } from "./components/checkout-order";
import { OwnerBalance } from "./components/owner-balance";
import { ReturnStatus } from "./components/return-status";
import { loadPurchase } from "./checkout-purchase";
import {
  isFree,
  orderOfChange,
  orderOfPack,
  orderOfRenewal,
  orderOfSeats,
  parseCheckoutRequest,
  type OrderView,
} from "./checkout-rules";
import { formatMoney } from "./money";
import { proofLimitsOf } from "./proof-rules";
import { methodsOf } from "./provider-adapters";
import { giftOf, mayPayNow } from "./subscription-rules";
import { isReference, returnParamsOf } from "./return-rules";
import { openBillingPage } from "./subscription-pages";

type Params = Record<string, string | string[] | undefined>;
const first = (value: string | string[] | undefined): string | undefined =>
  Array.isArray(value) ? value[0] : value;

/**
 * `/billing/checkout`: the one screen that charges. It exists only where the backend has billing AND payments (a backend
 * with no provider on answers 404, like a backend with no billing). What it shows comes from the backend: the quote of a
 * purchase or of a change, the next charge, the price of a pack; the methods from `payment_providers`.
 */
export async function CheckoutPage({ searchParams }: { searchParams: Promise<Params> }) {
  const { access } = await openBillingPage();
  if (access === null) return <NoAccess />;
  const params = await searchParams;
  const request = parseCheckoutRequest(params);
  if (request === null) return redirect("/billing/plans");

  const [t, locale, catalog, mine, billing] = await Promise.all([
    getTranslations("billing.checkout"),
    getLocale(),
    loadPublicPlans(),
    getMySubscription(access.session),
    loadBilling(),
  ]);
  if (!catalog.ok || !mine.ok) return <LoadError />;
  // No payment provider on: there is nothing to pay with, so there is no checkout
  if (catalog.value.providers.length === 0) notFound();
  const plans = catalog.value.plans;

  const canPay = canManageBilling(access.context);
  const gift = giftOf(mine.value.subscription) !== null;
  let order: OrderView | null = null;
  let coupon: CouponPlace | null = null;
  if (request.kind === "pack") {
    // A pack of credits: the module must be on, and the pack must still be on sale
    if (!hasModule(access.context, "credits")) notFound();
    // As with a plan, only who may pay gets a quote
    if (canPay && request.priceId !== null) {
      const pack = await findPackOnSale(access.session, request.priceId);
      if (!pack.ok) return <LoadError />;
      if (pack.value !== null) order = orderOfPack(pack.value);
    }
  } else if (request.kind === "buy" || request.kind === "trial") {
    // Only who may pay gets a quote: anybody else reads whom to ask
    if (canPay) {
      const bought = await loadPurchase(access.session, request, plans, mine.value);
      if ("failed" in bought) return <LoadError />;
      if ("goTo" in bought) return redirect(bought.goTo);
      order = bought.order;
      if (order.kind === "buy" && request.priceId !== null)
        coupon = {
          priceId: request.priceId,
          applied: bought.coupon,
          problem: bought.couponProblem,
        };
    }
  } else if (request.kind === "seats" && request.seats != null) {
    const quote = await getSeatsQuote(access.session, request.seats);
    // Only more seats that cost something are paid here; the rest is confirmed in the dialog of the seats
    if (quote.ok && quote.value.chargeNow > 0) order = orderOfSeats(mine.value, quote.value);
  } else if (request.kind === "change" && request.priceId !== null) {
    const quote = await getChangeQuote(access.session, request.priceId, request.seats ?? null);
    if (quote.ok && quote.value.chargeNow > 0) {
      const price = plans
        .flatMap((plan) => plan.prices)
        .find((candidate) => candidate.id === request.priceId);
      order = orderOfChange(plans, quote.value, price ?? null);
    }
  } else {
    order = orderOfRenewal(mine.value);
    // A coupon is for the price of the next period
    const late = mine.value.subscription;
    if (late?.nextCharge != null && mayPayNow(late))
      coupon = { priceId: late.nextCharge.priceId, applied: null, problem: null };
  }
  // One coupon per charge, and the ones of the account go first: with one of them there is nothing to type
  const taken = order?.taken?.discount ?? 0;
  if (!frontendConfig.PAYMENTS.COUPONS || (taken > 0 && coupon?.applied === null)) coupon = null;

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
  if (order === null && canPay) return redirect(backHref);

  // A purchase with a free trial that is still there IS the trial, whatever the address says
  const kind = order?.kind ?? request.kind;
  const methods = methodsOf(catalog.value.providers, {
    savesCard: kind === "trial",
    atOnce: kind === "renew" && (mine.value.subscription?.nextRetryAt ?? null) !== null,
  });
  const free = order !== null && isFree(order, billing.trialPaymentMethod);
  const amount = order === null ? "" : formatMoney(order.dueNow ?? 0, order.currency, locale);
  const payLabel =
    kind === "trial"
      ? t(free ? "pay.trialFree" : "pay.trial")
      : free
        ? t("pay.free")
        : t(kind === "renew" ? "pay.renew" : "pay.now", { amount });

  const owned = order !== null && order.dueNow === null;
  const about = owned ? "owned" : free ? (kind === "trial" ? "trialFree" : "free") : kind;

  return (
    <>
      <PageHeader
        title={t("title")}
        description={t(`description.${about}`)}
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
        {order === null ? null : (
          <CheckoutOrder
            order={order}
            savesCard={billing.trialPaymentMethod === "start"}
            endsGift={gift && request.kind === "buy"}
          />
        )}
        <div className="flex flex-col gap-4">
          {!canPay || order === null ? (
            <InlineAlert tone="info">
              <p className="m-0" data-testid="checkout-read-only">
                {access.context.tenancy === "single" ? t("readOnlySingle") : t("readOnly")}
              </p>
            </InlineAlert>
          ) : methods.length === 0 && !free ? (
            <InlineAlert tone="warning">
              <p className="m-0" data-testid="checkout-no-methods">
                {t("noMethods")}
              </p>
            </InlineAlert>
          ) : (
            <CheckoutForm
              kind={kind}
              planCode={request.planCode}
              priceId={request.priceId}
              seats={order.seats?.count ?? null}
              methods={methods}
              payLabel={payLabel}
              legal={await legalLinksHere()}
              free={free}
              owned={owned}
              paidOnce={order.paidOnce ?? false}
              coupon={coupon}
              reviewHours={frontendConfig.PAYMENTS.MANUAL_REVIEW_HOURS}
              proofLimits={proofLimitsOf(billing)}
              wallets={billing.wallets}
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
  const [found, mine] = await Promise.all([
    findPaymentByReference(access.session, reference),
    getMySubscription(access.session),
  ]);
  if (!found.ok) return <LoadError />;
  if (found.value === null) return missing;
  return (
    <ReturnStatus
      payment={found.value}
      returned={returnParamsOf(params)}
      waitSeconds={getConfig().paymentWaitSeconds}
      balance={mine.ok ? <OwnerBalance data={mine.value} /> : null}
    />
  );
}
