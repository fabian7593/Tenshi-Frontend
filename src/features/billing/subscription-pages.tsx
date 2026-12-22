import { getTranslations } from "next-intl/server";
import { notFound } from "next/navigation";
import type { ReactNode } from "react";
import { Button, InlineAlert, LoadError, PageHeader, TabNav } from "@/components/ui";
import { ArrowLeft } from "lucide-react";
import Link from "@/components/ui/link";
import { planIntentFrom } from "@/lib/session/plan-intent";
import { readPlanIntent } from "@/lib/session/write";
import { loadBilling, requireContext } from "@/features/auth/server";
import { NoAccess, openPage, pageCrumbs } from "@/features/home";
import { canManageBilling } from "./access";
import { methodsOf } from "./provider-adapters";
import { CoveredCard } from "./components/covered-card";
import { PlanChooser } from "./components/plan-chooser";
import { SubscriptionSummary } from "./components/subscription-summary";
import { UsageBars } from "./components/usage-bars";
import { loadPublicPlans } from "./dal/plans";
import { billingTabs } from "./tabs";
import { getMySubscription, getMyUsage, loadPlanFits } from "./dal/subscription";
import type { PlanOver } from "./plan-fit-rules";
import { minSeats, onlyPerSeat } from "./seat-rules";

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
async function Frame({
  crumb,
  money,
  children,
}: {
  crumb?: string;
  /** The tabs of the customer's money are shown (a way to pay exists and the person manages the billing). */
  money: boolean;
  children: ReactNode;
}) {
  const t = await getTranslations("billing.subscription");
  return (
    <>
      <PageHeader
        title={t("title")}
        description={t("description")}
        crumbs={await pageCrumbs(HREF, crumb)}
      />
      <TabNav label={t("tabs.label")} items={await billingTabs(money)} />
      {children}
    </>
  );
}

type Opened = NonNullable<Awaited<ReturnType<typeof openBillingPage>>["access"]>;

/**
 * For the cancel dialog of a company: the default plan and what it would not fit (`GET /me/subscription/fit`), so the
 * owner reads beforehand what will be paused. `null` for one person, for who may not cancel, or with nothing running.
 */
async function pausePreviewFor(
  access: Opened,
  catalog: Awaited<ReturnType<typeof loadPublicPlans>>,
  mine: Awaited<ReturnType<typeof getMySubscription>>,
): Promise<{ planName: string; over: PlanOver[] } | null> {
  if (access.context.tenancy !== "multi" || !canManageBilling(access.context)) return null;
  if (!catalog.ok || !mine.ok || mine.value.covered || mine.value.subscription === null)
    return null;
  // A plan the platform gave is not canceled by who has it
  if (mine.value.subscription.complimentary) return null;
  const fallback = catalog.value.plans.find((plan) => plan.isDefault);
  if (fallback === undefined || fallback.code === mine.value.plan?.code) return null;
  const fits = await loadPlanFits(access.session, [{ code: fallback.code }]);
  return { planName: fallback.name, over: [...(fits[fallback.code] ?? [])] };
}

/** `/billing`: the plan, its price, state and dates, how the next period is paid, and the actions. */
export async function SubscriptionPage({ searchParams }: { searchParams: Promise<Params> }) {
  const { access, billing } = await openBillingPage();
  if (access === null) return <NoAccess />;
  const [mine, catalog] = await Promise.all([getMySubscription(access.session), loadPublicPlans()]);
  const payable = catalog.ok && methodsOf(catalog.value.providers, { savesCard: false }).length > 0;
  const covered = mine.ok && mine.value.covered;
  const pause = await pausePreviewFor(access, catalog, mine);
  return (
    <Frame money={!covered && payable && canManageBilling(access.context)}>
      {covered ? (
        <CoveredCard
          agencyName={
            access.context.agencyAccess?.agencyName ??
            (mine.ok ? (mine.value.coveredBy ?? null) : null)
          }
        />
      ) : mine.ok ? (
        <SubscriptionSummary
          payable={payable}
          data={mine.value}
          now={new Date().toISOString()}
          canManage={canManageBilling(access.context)}
          single={access.context.tenancy === "single"}
          cancelReasons={billing.cancelReasons}
          pause={pause}
          resumed={(await searchParams).resumed === "1"}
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
  const [usage, catalog, mine] = await Promise.all([
    getMyUsage(access.session),
    loadPublicPlans(),
    getMySubscription(access.session),
  ]);
  const covered = mine.ok && mine.value.covered;
  const t = await getTranslations("billing.usage");
  const money =
    !covered &&
    catalog.ok &&
    methodsOf(catalog.value.providers, { savesCard: false }).length > 0 &&
    canManageBilling(access.context);
  return (
    <Frame money={money}>
      <p className="m-0 text-sm text-muted">{t("description")}</p>
      {usage.ok ? (
        <UsageBars
          metrics={usage.value}
          canChange={!covered && canManageBilling(access.context)}
          perSeat={mine.ok && mine.value.seats?.perSeat === true}
        />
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
    planIntentFrom(first(params.plan), first(params.price), first(params.seats)) ??
    (stored === null
      ? null
      : { plan: stored.plan, price: stored.price, seats: stored.seats ?? undefined }) ??
    (await readPlanIntent());
  const [catalog, mine] = await Promise.all([loadPublicPlans(), getMySubscription(access.session)]);
  const canManage = canManageBilling(access.context);
  // A company asks first whether each other plan fits what it has (people, client workspaces); one person always fits
  const fits =
    canManage && access.context.tenancy === "multi" && catalog.ok && mine.ok && !mine.value.covered
      ? await loadPlanFits(
          access.session,
          catalog.value.plans
            .filter((plan) => plan.code !== mine.value.plan?.code)
            // A plan sold only per person fits everybody who gets a seat: it is asked with a seat for each one
            .map((plan) => ({
              code: plan.code,
              ...(onlyPerSeat(plan) ? { seats: minSeats(mine.value.seats) } : {}),
            })),
        )
      : {};
  return (
    <>
      <PageHeader
        title={t("title")}
        description={t("description")}
        crumbs={await pageCrumbs(HREF, t("title"))}
        actions={
          /* On a phone the breadcrumb already is the way back (the pattern of the shell): one back, not two */
          <Button asChild variant="secondary" className="max-md:hidden">
            <Link href="/billing">
              <ArrowLeft aria-hidden="true" />
              {t("back")}
            </Link>
          </Button>
        }
      />
      {!catalog.ok || !mine.ok ? (
        <LoadError />
      ) : mine.value.covered ? (
        <CoveredCard
          agencyName={
            access.context.agencyAccess?.agencyName ??
            (mine.ok ? (mine.value.coveredBy ?? null) : null)
          }
        />
      ) : catalog.value.plans.length === 0 ? (
        <InlineAlert tone="info">{t("description")}</InlineAlert>
      ) : (
        <PlanChooser
          plans={catalog.value.plans}
          trialMode={billing.trialPaymentMethod}
          now={new Date().toISOString()}
          mine={mine.value}
          canManage={canManage}
          intent={intent}
          canceled={first(params.canceled) === "1"}
          payable={methodsOf(catalog.value.providers, { savesCard: false }).length > 0}
          fits={fits}
        />
      )}
    </>
  );
}
