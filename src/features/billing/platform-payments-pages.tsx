import { getTimeZone, getTranslations } from "next-intl/server";
import { notFound } from "next/navigation";
import { LoadError, PageHeader } from "@/components/ui";
import { can } from "@/lib/session";
import { parseTableState, toBackendQuery, type SearchParams } from "@/lib/table";
import { loadBilling, requireContext } from "@/features/auth/server";
import { NoAccess, openPage, pageCrumbs } from "@/features/home";
import { AdminPaymentDetail } from "./components/admin-payment-detail";
import { AdminPaymentsTable } from "./components/admin-payments-table";
import { loadPublicPlans } from "./dal/plans";
import { getAdminPayment, getAdminReceipt, listAdminPayments } from "./dal/payments-admin";
import { isPaid, isRefunded } from "./payment-rules";
import {
  ADMIN_PAYMENTS_TABLE,
  KNOWN_PROVIDERS,
  PAYMENT_PERMISSIONS,
  adminPaymentsQuery,
} from "./payments-admin-rules";

const HREF = "/platform/payments";

/**
 * The payments of the platform exist only where billing is on AND a way to pay is offered (a provider): anywhere else
 * they answer 404, as the price page does. Then the menu rule decides who may open them (hiding is comfort; this is the
 * closed door). `manualOn` says whether the transfer provider is on, which is what makes "Approve" and "Reject" exist.
 */
async function openPaymentsPage() {
  await requireContext();
  const billing = await loadBilling();
  if (!billing.available) notFound();
  const catalog = await loadPublicPlans();
  // The catalog failing is not "no provider": the page opens and the backend judges each call
  const providers = catalog.ok ? catalog.value.providers.map((provider) => provider.name) : null;
  if (providers !== null && providers.length === 0) notFound();
  const access = await openPage(HREF);
  return { access, providers: providers ?? [], manualOn: providers?.includes("manual") ?? false };
}

const idOf = (raw: string): number | null => {
  const id = Number(raw);
  return /^[1-9]\d{0,14}$/.test(raw) && Number.isSafeInteger(id) ? id : null;
};

/** `/platform/payments`: every payment of the platform, with search, filters, sorting and pages from the backend. */
export async function AdminPaymentsPage({ searchParams }: { searchParams: Promise<SearchParams> }) {
  const { access, providers } = await openPaymentsPage();
  if (access === null) return <NoAccess />;
  const [t, state] = await Promise.all([
    getTranslations("billing.platformPayments"),
    searchParams.then((params) => parseTableState(params, ADMIN_PAYMENTS_TABLE)),
  ]);
  const list = await listAdminPayments(
    access.session,
    adminPaymentsQuery(toBackendQuery(state), await getTimeZone()),
  );
  const single = access.context.tenancy === "single";
  return (
    <>
      <PageHeader
        title={t("title")}
        description={single ? t("descriptionSingle") : t("description")}
        crumbs={await pageCrumbs(HREF)}
      />
      <AdminPaymentsTable
        rows={list.ok ? list.value.rows : []}
        total={list.ok ? list.value.total : 0}
        state={state}
        error={!list.ok}
        providers={[...new Set([...providers, ...KNOWN_PROVIDERS])]}
        single={single}
      />
    </>
  );
}

/** `/platform/payments/{id}`: one payment with its history and the actions the person may take on it. */
export async function AdminPaymentDetailPage({ id: rawId }: { id: string }) {
  const { access, manualOn } = await openPaymentsPage();
  if (access === null) return <NoAccess />;
  const id = idOf(rawId);
  if (id === null) notFound();
  const t = await getTranslations("billing.platformPayments");
  const payment = await getAdminPayment(access.session, id);
  if (!payment.ok) {
    if (payment.error.kind === "http" && [400, 404].includes(payment.error.status)) notFound();
    if (payment.error.kind === "http" && payment.error.status === 403) return <NoAccess />;
    return (
      <>
        <PageHeader title={t("title")} crumbs={await pageCrumbs(HREF)} />
        <LoadError />
      </>
    );
  }
  const view = payment.value;
  const hasReceipt =
    isPaid(view.status) || view.status === "partially_refunded" || isRefunded(view.status);
  const receipt = hasReceipt ? await getAdminReceipt(access.session, id) : null;
  return (
    <>
      <PageHeader
        title={t("detail.title", { reference: view.reference })}
        crumbs={await pageCrumbs(HREF, view.reference)}
      />
      <AdminPaymentDetail
        payment={view}
        receipt={receipt?.ok === true ? receipt.value : null}
        canUpdate={can(access.context, PAYMENT_PERMISSIONS.update)}
        manualOn={manualOn}
        single={access.context.tenancy === "single"}
      />
    </>
  );
}
