import { getTranslations } from "next-intl/server";
import { notFound } from "next/navigation";
import type { ReactNode } from "react";
import { Button, InlineAlert, LoadError, PageHeader, TabNav } from "@/components/ui";
import { ArrowLeft } from "lucide-react";
import Link from "next/link";
import { planIntentFrom } from "@/lib/session/plan-intent";
import { readPlanIntent } from "@/lib/session/write";
import { loadBilling, requireContext } from "@/features/auth/server";
import { NoAccess, openPage, pageCrumbs } from "@/features/home";
import { canManageBilling } from "./access";
import { methodsOf } from "./payment-rules";
import { PlanChooser } from "./components/plan-chooser";
import { SubscriptionSummary } from "./components/subscription-summary";
import { UsageBars } from "./components/usage-bars";
import { loadPublicPlans } from "./dal/plans";
import { getMySubscription, getMyUsage } from "./dal/subscription";

const HREF = "/billing";

/**
 * "My subscription" exists only where the backend has the module billing (anywhere else it answers 404, as the price
 * page does). The menu rule then decides who may open it (hiding is comfort; this is the closed door). Everybody in the
 * company may read it; changing it needs the permission `organization.billing` (the owner, in a single-company app).
 */
export async function openBillingPage() {
  await requireContext();
  const billing = await loadBilling();
  if (!billing.available) notFound();
  return { access: await openPage(HREF), billing };
}

/** The title and the two tabs (Plan and Usage) of the subscription; the pages sit inside it. */
async function Frame({ crumb, children }: { crumb?: string; children: ReactNode }) {
  const t = await getTranslations("billing.subscription");
  return (
    <>
      <PageHeader
        title={t("title")}
        description={t("description")}
        crumbs={await pageCrumbs(HREF, crumb)}
      />
      <TabNav
        label={t("tabs.label")}
        items={[
          { href: "/billing", label: t("tabs.plan"), exact: true },
          { href: "/billing/usage", label: t("tabs.usage") },
        ]}
      />
      {children}
    </>
  );
}

/** `/billing`: the plan, its price, state and dates, how the next period is paid, and the actions. */
export async function SubscriptionPage() {
  const { access } = await openBillingPage();
  if (access === null) return <NoAccess />;
  const [mine, catalog] = await Promise.all([getMySubscription(access.session), loadPublicPlans()]);
  return (
    <Frame>
      {mine.ok ? (
        <SubscriptionSummary
          payable={
            catalog.ok && methodsOf(catalog.value.providers, { savesCard: false }).length > 0
          }
          data={mine.value}
          now={new Date().toISOString()}
          canManage={canManageBilling(access.context)}
          single={access.context.tenancy === "single"}
        />
      ) : (
        <LoadError />
      )}
    </Frame>
  );
}

/** `/billing/usage`: one bar per metric of the plan, with what is left and when it starts again. */
export async function UsagePage() {
  const { access } = await openBillingPage();
  if (access === null) return <NoAccess />;
  const usage = await getMyUsage(access.session);
  const t = await getTranslations("billing.usage");
  return (
    <Frame>
      <p className="m-0 text-sm text-muted">{t("description")}</p>
      {usage.ok ? (
        <UsageBars metrics={usage.value} canChange={canManageBilling(access.context)} />
      ) : (
        <LoadError />
      )}
    </Frame>
  );
}

type Params = Record<string, string | string[] | undefined>;
const first = (value: string | string[] | undefined): string | undefined =>
  Array.isArray(value) ? value[0] : value;

/**
 * `/billing/plans`: choose or change the plan. The plan the person chose before (in the address, or on the SERVER as
 * `plan_intent` of the context, so it follows them to any device; the small cookie of the browser is only the fallback) is
 * pointed out; the chooser uses it up once it shows it. `?canceled=1` is where a canceled checkout comes back to.
 */
export async function ChoosePlanPage({ searchParams }: { searchParams: Promise<Params> }) {
  const { access, billing } = await openBillingPage();
  if (access === null) return <NoAccess />;
  const [t, params] = await Promise.all([getTranslations("billing.choose"), searchParams]);
  const stored = access.context.planIntent;
  const intent =
    planIntentFrom(first(params.plan), first(params.price)) ??
    (stored === null ? null : { plan: stored.plan, price: stored.price }) ??
    (await readPlanIntent());
  const [catalog, mine] = await Promise.all([loadPublicPlans(), getMySubscription(access.session)]);
  return (
    <>
      <PageHeader
        title={t("title")}
        description={t("description")}
        crumbs={await pageCrumbs(HREF, t("title"))}
        actions={
          <Button asChild variant="secondary">
            <Link href="/billing">
              <ArrowLeft aria-hidden="true" />
              {t("back")}
            </Link>
          </Button>
        }
      />
      {!catalog.ok || !mine.ok ? (
        <LoadError />
      ) : catalog.value.plans.length === 0 ? (
        <InlineAlert tone="info">{t("description")}</InlineAlert>
      ) : (
        <PlanChooser
          plans={catalog.value.plans}
          trialMode={billing.trialPaymentMethod}
          now={new Date().toISOString()}
          mine={mine.value}
          canManage={canManageBilling(access.context)}
          intent={intent}
          canceled={first(params.canceled) === "1"}
          payable={methodsOf(catalog.value.providers, { savesCard: false }).length > 0}
        />
      )}
    </>
  );
}
