import { getTranslations } from "next-intl/server";
import { notFound } from "next/navigation";
import { InlineAlert, LoadError, PageHeader } from "@/components/ui";
import { can } from "@/lib/session";
import { parseTableState, toBackendQuery, type SearchParams } from "@/lib/table";
import { loadBilling, requireContext } from "@/features/auth/server";
import { NoAccess, openPage, pageCrumbs } from "@/features/home";
import { frontendConfig } from "../../../tenshi-web.config";
import { COUPON_PERMISSIONS, COUPONS_TABLE } from "./coupon-admin-rules";
import { CouponEditor } from "./components/coupon-editor";
import { CouponsAdminTable } from "./components/coupons-admin-table";
import { getCoupon, listCoupons } from "./dal/coupons-admin";
import { loadPlanChoices } from "./plan-choices";

const HREF = "/platform/coupons";

/**
 * The coupons of the platform exist only where billing is on AND the template keeps coupons (`PAYMENTS.COUPONS`):
 * anywhere else they answer 404. Then the menu rule decides who may open them.
 */
async function openCouponsPage() {
  await requireContext();
  const billing = await loadBilling();
  if (!billing.available || !frontendConfig.PAYMENTS.COUPONS) notFound();
  return { access: await openPage(HREF), billing };
}

/** `/platform/coupons`: every coupon, with search, filters, sorting and pages from the backend. */
export async function AdminCouponsPage({ searchParams }: { searchParams: Promise<SearchParams> }) {
  const { access } = await openCouponsPage();
  if (access === null) return <NoAccess />;
  const [t, state] = await Promise.all([
    getTranslations("billing.platformCoupons"),
    searchParams.then((params) => parseTableState(params, COUPONS_TABLE)),
  ]);
  const list = await listCoupons(access.session, toBackendQuery(state));
  return (
    <>
      <PageHeader
        title={t("title")}
        description={t("description")}
        crumbs={await pageCrumbs(HREF)}
      />
      <CouponsAdminTable
        rows={list.ok ? list.value.rows : []}
        total={list.ok ? list.value.total : 0}
        state={state}
        error={!list.ok}
        permissions={Object.values(COUPON_PERMISSIONS).filter((key) => can(access.context, key))}
      />
    </>
  );
}

/** `/platform/coupons/new` (`id` is `null`) and `/platform/coupons/[id]`: the editor of a coupon as a full page. */
export async function CouponEditorPage({ id }: { id: string | null }) {
  const { access, billing } = await openCouponsPage();
  if (access === null) return <NoAccess />;
  const { session, context } = access;
  const t = await getTranslations("billing.platformCoupons.editor");
  let coupon = null;
  if (id !== null) {
    if (!/^[1-9]\d{0,14}$/.test(id)) notFound();
    const found = await getCoupon(session, Number(id));
    if (!found.ok) {
      if (found.error.kind === "http" && [400, 404].includes(found.error.status)) notFound();
      return <LoadError />;
    }
    coupon = found.value;
  } else if (!can(context, COUPON_PERMISSIONS.create)) {
    notFound();
  }
  const plans = await loadPlanChoices(session, context);
  const title = coupon === null ? t("newTitle") : coupon.name;
  return (
    <>
      <PageHeader
        title={title}
        description={coupon === null ? t("newBody") : t("editBody", { code: coupon.code })}
        crumbs={await pageCrumbs(HREF, title)}
      />
      {coupon?.status === "archived" ? (
        <InlineAlert tone="warning">{t("archivedBody")}</InlineAlert>
      ) : null}
      <CouponEditor
        coupon={coupon}
        plans={plans}
        currency={billing.currency}
        permissions={Object.values(COUPON_PERMISSIONS).filter((key) => can(context, key))}
      />
    </>
  );
}
