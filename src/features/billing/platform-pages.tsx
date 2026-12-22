import { getTranslations } from "next-intl/server";
import { notFound } from "next/navigation";
import { InlineAlert, LoadError, PageHeader } from "@/components/ui";
import { capabilityList } from "@/lib/capabilities";
import { can, hasModule } from "@/lib/session";
import { parseTableState, toBackendQuery, type SearchParams } from "@/lib/table";
import { loadBilling, loadCapabilities, loadSaas, requireContext } from "@/features/auth/server";
import { NoAccess, openPage, pageCrumbs } from "@/features/home";
import { getAiFeatures, getAiMargins } from "@/features/ai/server";
import { SUBSCRIPTIONS_TABLE } from "./admin-rules";
import { PlanEditor } from "./components/plan-editor";
import { PlansTable } from "./components/plans-table";
import { SubscriptionsTable } from "./components/subscriptions-table";
import { getPlan, getPlanOptions, listPlans } from "./dal/plans";
import { listSubscriptions } from "./dal/subscriptions-admin";
import { PLANS_TABLE } from "./list-rules";
import { AI_PLAN_PIECES } from "./plan-ai";
import { NO_OPTIONS } from "./plan-options";
import { loadPlanChoices } from "./plan-choices";

const HREF = "/platform/plans";

/**
 * The plan screens exist only where the backend has the module billing: anywhere else they answer 404, as the price
 * page does. Then the menu rule decides who may open them (hiding is comfort; this is the closed door).
 */
async function openPlansPage() {
  await requireContext();
  const billing = await loadBilling();
  if (!billing.available) notFound();
  return { access: await openPage(HREF), billing };
}

/** `/platform/plans`: every plan of the platform, with search, filters, subscribers and a button for a new one. */
export async function PlansPage({ searchParams }: { searchParams: Promise<SearchParams> }) {
  const { access } = await openPlansPage();
  if (access === null) return <NoAccess />;
  const [t, state] = await Promise.all([
    getTranslations("billing.plans"),
    searchParams.then((params) => parseTableState(params, PLANS_TABLE)),
  ]);
  const list = await listPlans(access.session, toBackendQuery(state));
  return (
    <>
      <PageHeader
        title={t("title")}
        description={t("description")}
        crumbs={await pageCrumbs(HREF)}
      />
      <PlansTable
        rows={list.ok ? list.value.rows : []}
        total={list.ok ? list.value.total : 0}
        state={state}
        error={!list.ok}
        permissions={["plan.create", "plan.update"].filter((key) => can(access.context, key))}
      />
    </>
  );
}

const SUBSCRIPTIONS_HREF = "/platform/subscriptions";

/**
 * `/platform/subscriptions`: the subscriptions of everyone (of every company, or of every user in a single-company app),
 * with search and filters done by the backend, and the actions of the platform on them. Same doors as the plans: the
 * module billing, then the menu rule.
 */
export async function SubscriptionsAdminPage({
  searchParams,
}: {
  searchParams: Promise<SearchParams>;
}) {
  await requireContext();
  const billing = await loadBilling();
  if (!billing.available) notFound();
  const access = await openPage(SUBSCRIPTIONS_HREF);
  if (access === null) return <NoAccess />;
  const single = access.context.tenancy === "single";
  const [t, state, plans, saas] = await Promise.all([
    getTranslations("billing.admin"),
    searchParams.then((params) => parseTableState(params, SUBSCRIPTIONS_TABLE)),
    loadPlanChoices(access.session, access.context),
    loadSaas(),
  ]);
  const list = await listSubscriptions(access.session, toBackendQuery(state));
  return (
    <>
      <PageHeader
        title={t("title")}
        description={single ? t("descriptionSingle") : t("description")}
        crumbs={await pageCrumbs(SUBSCRIPTIONS_HREF)}
      />
      <SubscriptionsTable
        rows={list.ok ? list.value.rows : []}
        total={list.ok ? list.value.total : 0}
        state={state}
        error={!list.ok}
        permissions={["subscription.create", "subscription.update"].filter((key) =>
          can(access.context, key),
        )}
        plans={plans}
        single={single}
        seatsOn={saas.companies && saas.seats}
      />
    </>
  );
}

/** `/platform/plans/new` (`id` is `null`) and `/platform/plans/[id]`: the editor of a plan as a full page. */
export async function PlanEditorPage({ id }: { id: string | null }) {
  const { access, billing } = await openPlansPage();
  if (access === null) return <NoAccess />;
  const { session, context } = access;
  const t = await getTranslations("billing.editor");
  let plan = null;
  if (id !== null) {
    if (!/^[1-9]\d{0,9}$/.test(id)) notFound();
    const found = await getPlan(session, Number(id));
    if (!found.ok) {
      if (found.error.kind === "http" && [400, 404].includes(found.error.status)) notFound();
      return <LoadError />;
    }
    plan = found.value;
  } else if (!can(context, "plan.create")) {
    notFound();
  }
  const title = plan === null ? t("newTitle") : plan.name;
  const aiOn = hasModule(context, "ai");
  const creditsOn = hasModule(context, "credits");
  // The AI of a plan (phase 3): the pieces sold by plan, and the margins (only the super admin; 409 without credits)
  const [options, saas, capabilities, features, margins] = await Promise.all([
    getPlanOptions(session),
    loadSaas(),
    loadCapabilities(),
    aiOn ? getAiFeatures(session) : Promise.resolve(null),
    aiOn && creditsOn ? getAiMargins(session) : Promise.resolve(null),
  ]);
  const byPlan = features?.ok === true ? features.value.byPlan : [];
  const ai = aiOn
    ? {
        pieces: AI_PLAN_PIECES.filter((piece) => byPlan.includes(piece)),
        ragOn: hasModule(context, "rag"),
        margins:
          margins?.ok === true
            ? {
                worstUsdPerCredit: margins.value.worstUsdPerCredit,
                worstUsdPerCreditStandard: margins.value.worstUsdPerCreditStandard,
                planMaxPercent: margins.value.planMaxPercent,
                plan: plan === null ? null : (margins.value.plans.get(plan.id) ?? null),
              }
            : null,
      }
    : null;
  return (
    <>
      <PageHeader
        title={title}
        description={plan === null ? t("newBody") : t("editBody")}
        crumbs={await pageCrumbs(HREF, title)}
      />
      {plan?.status === "archived" ? (
        <InlineAlert tone="warning">{t("archivedBody")}</InlineAlert>
      ) : null}
      <PlanEditor
        plan={plan}
        trialMode={billing.trialPaymentMethod}
        creditsOn={creditsOn}
        ai={ai}
        seats={!saas.companies ? "none" : saas.seats ? "on" : "off"}
        agencies={saas.companies && saas.subAccounts}
        options={options.ok ? options.value : NO_OPTIONS}
        languages={capabilityList(capabilities, "languages")}
        currency={billing.currency}
        can={{
          create: can(context, "plan.create"),
          update: can(context, "plan.update"),
          priceCreate: can(context, "plan_price.create"),
          priceUpdate: can(context, "plan_price.update"),
        }}
      />
    </>
  );
}
