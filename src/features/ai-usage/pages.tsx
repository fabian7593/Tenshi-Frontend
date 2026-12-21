import { getTranslations } from "next-intl/server";
import { notFound } from "next/navigation";
import { InlineAlert, LoadError } from "@/components/ui";
import { fileAddress, markOf } from "@/lib/drawn-for";
import { hasModule } from "@/lib/session";
import type { SessionContext } from "@/lib/session";
import type { SessionData } from "@/lib/session/payload";
import { OrgAiTabs, getCaps } from "@/features/ai/server";
import { loadSaas, requireContext } from "@/features/auth/server";
import { NoAccess, openPage } from "@/features/home";
import { OrgFrame } from "@/features/organizations";
import { UsageBoard } from "./components/usage-board";
import { UsageControls } from "./components/usage-controls";
import { loadUsage } from "./load";
import { MY_USAGE_HREF, ORG_USAGE_HREF, canSeeMyUsage } from "./nav";
import { parseUsageQuery, usageHref } from "./rules";

type Params = Promise<Record<string, string | string[] | undefined>>;

/** The controls and the board of one reach, with the monthly limit when the page shows this month. */
async function UsageSection({
  base,
  reach,
  session,
  context,
  params,
}: {
  base: string;
  reach: "mine" | "organization";
  session: SessionData;
  context: SessionContext;
  params: Params;
}) {
  const query = parseUsageQuery(await params, new Date());
  const asked = reach === "mine" ? { ...query, person: null } : query;
  const credits = hasModule(context, "credits");
  const [t, data, caps] = await Promise.all([
    getTranslations("aiUsage"),
    loadUsage(session, reach, asked),
    credits && asked.period === "month" ? getCaps(session) : null,
  ]);
  // One person's limit is theirs, not the company's: with a person chosen there is none to compare with
  const own = caps?.ok === true && caps.value.enabled ? caps.value : null;
  const limit =
    own === null || asked.person !== null
      ? null
      : reach === "mine"
        ? own.mine.limit
        : (own.wallet?.limit ?? null);
  const person =
    asked.person === null
      ? null
      : (data?.people?.rows.find((row) => row.key === asked.person)?.label ?? t("people.left"));
  return (
    <div className="flex flex-col gap-5">
      <UsageControls
        base={base}
        query={asked}
        person={person}
        csvHref={fileAddress(usageHref(`${base}/csv`, asked), markOf(session))}
      />
      {data === null ? (
        <LoadError />
      ) : (
        <UsageBoard
          base={base}
          query={asked}
          data={data}
          credits={credits}
          limit={limit}
          mine={reach === "mine"}
        />
      )}
    </div>
  );
}

/** `/org/ai/usage` (P16): the use of the AI of the whole company, for who may see it (`ai.usage_organization`). */
export async function OrgUsagePage({ searchParams }: { searchParams: Params }) {
  const { context } = await requireContext();
  const saas = await loadSaas();
  if (context.tenancy !== "multi" || !saas.companies || !hasModule(context, "ai")) notFound();
  const access = await openPage(ORG_USAGE_HREF);
  if (access === null || context.organization === null) return <NoAccess />;
  const t = await getTranslations("aiUsage.company");
  return (
    <OrgFrame href={ORG_USAGE_HREF} context={context}>
      <OrgAiTabs />
      <div className="flex flex-col gap-1">
        <h2 className="m-0 text-lg font-semibold">{t("title")}</h2>
        <p className="m-0 text-sm text-muted">{t("body", { name: context.organization.name })}</p>
      </div>
      <UsageSection
        base={ORG_USAGE_HREF}
        reach="organization"
        session={access.session}
        context={context}
        params={searchParams}
      />
    </OrgFrame>
  );
}

/** `/account/ai`: the same page with only my use, in the company I entered. Every person who uses the AI has it. */
export async function MyUsagePage({ searchParams }: { searchParams: Params }) {
  const { session, context } = await requireContext();
  if (!canSeeMyUsage(context)) notFound();
  const t = await getTranslations("aiUsage.mine");
  const company = context.organization?.name ?? null;
  return (
    <>
      <div className="flex flex-col gap-1">
        <h2 className="m-0 text-lg font-semibold">{t("title")}</h2>
        <p className="m-0 text-sm text-muted">
          {company === null ? t("body") : t("bodyCompany", { name: company })}
        </p>
      </div>
      {context.tenancy === "multi" && company === null ? (
        <InlineAlert tone="info">{t("noCompany")}</InlineAlert>
      ) : null}
      <UsageSection
        base={MY_USAGE_HREF}
        reach="mine"
        session={session}
        context={context}
        params={searchParams}
      />
    </>
  );
}
