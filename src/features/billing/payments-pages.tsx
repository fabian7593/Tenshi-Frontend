import { getTranslations } from "next-intl/server";
import { notFound } from "next/navigation";
import type { ReactNode } from "react";
import { InlineAlert, LoadError, PageHeader, TabNav } from "@/components/ui";
import { fileAddress, markOf } from "@/lib/drawn-for";
import { parseTableState, toBackendQuery, type SearchParams } from "@/lib/table";
import { loadBilling } from "@/features/auth/server";
import { pageCrumbs } from "@/features/home";
import { reasonOfError } from "@/lib/api-error";
import { frontendConfig } from "../../../tenshi-web.config";
import { canManageBilling } from "./access";
import { BillingDetailsForm } from "./components/billing-details-form";
import { CoveredCard } from "./components/covered-card";
import { CouponsCard } from "./components/coupons-card";
import { PaymentDetail } from "./components/payment-detail";
import { PaymentsTable } from "./components/payments-table";
import { PaymentMethodsPanel } from "./components/payment-methods";
import { listSavedMethods } from "./dal/payment-methods";
import { ReceiptDetail } from "./components/receipt-view";
import { ReceiptsList } from "./components/receipts-list";
import { getBillingDetails } from "./dal/billing-details";
import { listMyCoupons } from "./dal/coupons";
import { getPaymentDetail, listMyPayments } from "./dal/payments";
import { getMySubscription } from "./dal/subscription";
import { getReceipt, listReceipts } from "./dal/receipts";
import { loadPublicPlans } from "./dal/plans";
import { PAYMENTS_TABLE } from "./payment-list-rules";
import { proofLimitsOf } from "./proof-rules";
import { METHOD_RETURN_KEYS, returnParamsOf } from "./return-rules";
import { methodsOf } from "./provider-adapters";
import { openBillingPage } from "./subscription-pages";
import { billingTabs } from "./tabs";

/**
 * The tabs of the customer's money: My payments, the receipts and the billing details. They exist only where there is
 * a way to pay (a provider is offered) and only for the person who may manage the billing (`canManageBilling`): anyone
 * else gets the same 404 a page that does not exist gets, so nothing says they exist. The door is closed here on the
 * server; the menu only hides the way in.
 */
async function openMoneyPage() {
  const { access } = await openBillingPage();
  if (access === null) return { denied: true as const };
  if (!canManageBilling(access.context)) return { denied: true as const };
  const catalog = await loadPublicPlans();
  // Where nothing can be paid, there are no payments to show: the catalog failing is a load error, not a 404
  const payable =
    !catalog.ok || methodsOf(catalog.value.providers, { savesCard: false }).length > 0;
  if (!payable) notFound();
  const plans = catalog.ok ? catalog.value.plans : [];
  return { denied: false as const, access, plans };
}

async function MoneyFrame({
  crumb,
  title,
  description,
  children,
}: {
  crumb?: string;
  title: string;
  description?: string;
  children: ReactNode;
}) {
  const t = await getTranslations("billing.subscription");
  return (
    <>
      <PageHeader
        title={title}
        description={description}
        crumbs={await pageCrumbs("/billing", crumb)}
      />
      <TabNav label={t("tabs.label")} items={await billingTabs(true)} />
      {children}
    </>
  );
}

/** `/billing/payments`: my payments, and the coupons the company redeemed. */
export async function PaymentsPage({ searchParams }: { searchParams: Promise<SearchParams> }) {
  const opened = await openMoneyPage();
  if (opened.denied) return notFound();
  const { access, plans } = opened;
  const [t, state] = await Promise.all([
    getTranslations("billing.payments"),
    searchParams.then((params) => parseTableState(params, PAYMENTS_TABLE)),
  ]);
  const [list, coupons, mine] = await Promise.all([
    listMyPayments(access.session, toBackendQuery(state)),
    frontendConfig.PAYMENTS.COUPONS ? listMyCoupons(access.session) : null,
    frontendConfig.PAYMENTS.COUPONS ? getMySubscription(access.session) : null,
  ]);
  const charge = mine?.ok === true ? (mine.value.subscription?.nextCharge ?? null) : null;
  return (
    <MoneyFrame title={t("title")} description={t("description")} crumb={t("crumb")}>
      <PaymentsTable
        rows={list.ok ? list.value.rows : []}
        total={list.ok ? list.value.total : 0}
        state={state}
        error={!list.ok}
      />
      {coupons?.ok === true ? (
        <CouponsCard
          coupons={coupons.value}
          planNames={Object.fromEntries(plans.map((plan) => [plan.code, plan.name]))}
          byProvider={charge?.chargedBy === "provider"}
        />
      ) : null}
    </MoneyFrame>
  );
}

/** `/billing/payments/{id}`: one payment, with what the person may still do with it. */
export async function PaymentDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const opened = await openMoneyPage();
  if (opened.denied) return notFound();
  const id = idOf((await params).id);
  if (id === null) return notFound();
  const t = await getTranslations("billing.payments");
  const payment = await getPaymentDetail(opened.access.session, id);
  if (!payment.ok) {
    if (payment.error.kind === "http" && payment.error.status === 404) return notFound();
    return (
      <MoneyFrame title={t("title")} crumb={t("crumb")}>
        <LoadError />
      </MoneyFrame>
    );
  }
  return (
    <MoneyFrame
      title={t("detail.title", { reference: payment.value.reference })}
      crumb={payment.value.reference}
    >
      <PaymentDetail
        payment={payment.value}
        canManage={canManageBilling(opened.access.context)}
        reviewHours={frontendConfig.PAYMENTS.MANUAL_REVIEW_HOURS}
        proofLimits={proofLimitsOf(await loadBilling())}
      />
    </MoneyFrame>
  );
}

/** `/billing/receipts`: the receipts of the company. */
export async function ReceiptsPage() {
  const opened = await openMoneyPage();
  if (opened.denied) return notFound();
  const t = await getTranslations("billing.receipts");
  const list = await listReceipts(opened.access.session, { size: 100 });
  return (
    <MoneyFrame title={t("title")} description={t("subtitle")} crumb={t("crumb")}>
      {list.ok ? <ReceiptsList rows={list.value.rows} /> : <LoadError />}
    </MoneyFrame>
  );
}

/** `/billing/receipts/{id}`: one receipt in full, with its PDF. */
export async function ReceiptDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const opened = await openMoneyPage();
  if (opened.denied) return notFound();
  const id = idOf((await params).id);
  if (id === null) return notFound();
  const t = await getTranslations("billing.receipts");
  const receipt = await getReceipt(opened.access.session, id);
  if (!receipt.ok) {
    if (receipt.error.kind === "http" && receipt.error.status === 404) return notFound();
    return (
      <MoneyFrame title={t("title")} crumb={t("crumb")}>
        <LoadError />
      </MoneyFrame>
    );
  }
  return (
    <MoneyFrame title={t("title")} crumb={receipt.value.number}>
      <ReceiptDetail
        receipt={receipt.value}
        pdfHref={fileAddress(
          `/billing/receipts/${String(receipt.value.id)}/pdf`,
          markOf(opened.access.session),
        )}
      />
    </MoneyFrame>
  );
}

/** `/billing/details`: the name, tax id, address and email the next receipts carry. */
export async function BillingDetailsPage() {
  const opened = await openMoneyPage();
  if (opened.denied) return notFound();
  const t = await getTranslations("billing.details");
  const details = await getBillingDetails(opened.access.session);
  // A space its agency pays for has no billing details of its own: it says who pays, as the plan does
  const covered = !details.ok && reasonOfError(details.error) === "covered_by_agency";
  const mine = covered ? await getMySubscription(opened.access.session) : null;
  return (
    <MoneyFrame title={t("title")} description={t("description")} crumb={t("crumb")}>
      {details.ok ? (
        <BillingDetailsForm
          initial={details.value.values}
          canManage={canManageBilling(opened.access.context)}
        />
      ) : covered ? (
        <CoveredCard
          agencyName={
            opened.access.context.agencyAccess?.agencyName ??
            (mine?.ok === true ? (mine.value.coveredBy ?? null) : null)
          }
        />
      ) : (
        <LoadError />
      )}
      {details.ok ? <InlineAlert tone="info">{t("explain")}</InlineAlert> : null}
    </MoneyFrame>
  );
}

/** `/billing/payment-methods`: the saved cards and wallets of the payer, the principal and the backup. */
export async function PaymentMethodsPage({
  searchParams,
}: {
  searchParams: Promise<SearchParams>;
}) {
  const opened = await openMoneyPage();
  if (opened.denied) return notFound();
  const [t, billing, query] = await Promise.all([
    getTranslations("billing.methods"),
    loadBilling(),
    searchParams,
  ]);
  if (!billing.paymentMethods) notFound();
  const methods = await listSavedMethods(opened.access.session);
  const raw = typeof query.added === "string" ? query.added : "";
  return (
    <MoneyFrame title={t("title")} description={t("description")} crumb={t("crumb")}>
      {methods.ok ? (
        <PaymentMethodsPanel
          view={methods.value}
          canManage={canManageBilling(opened.access.context)}
          added={idOf(raw)}
          returned={returnParamsOf(query, METHOD_RETURN_KEYS)}
        />
      ) : (
        <LoadError />
      )}
    </MoneyFrame>
  );
}

const idOf = (raw: string): number | null => {
  const id = Number(raw);
  return /^[1-9]\d{0,14}$/.test(raw) && Number.isSafeInteger(id) ? id : null;
};
