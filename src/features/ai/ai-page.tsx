import { getTranslations } from "next-intl/server";
import { notFound } from "next/navigation";
import { InlineAlert, LoadError } from "@/components/ui";
import { can, hasModule } from "@/lib/session";
import { loadSaas, requireContext } from "@/features/auth/server";
import { getAutoPay, getMyPacks } from "@/features/credits/server";
import { CompanyMemoryCard } from "@/features/ai-memory";
import { companyMemoryOf } from "@/features/ai-memory/server";
import { NoAccess, openPage } from "@/features/home";
import { OrgFrame } from "@/features/organizations";
import { listMembers } from "@/features/organizations/server";
import { AiLevel } from "./components/ai-level";
import { CapsEditor } from "./components/caps-editor";
import type { MemberOption } from "./components/exceptions";
import { WhenOut } from "./components/when-out";
import { KnowledgeEditor } from "./components/knowledge-editor";
import { RulesEditor } from "./components/rules-editor";
import { StoppedList } from "./components/stopped-list";
import { getAiTiers } from "./dal/ai";
import { getCaps } from "./dal/caps";
import { getKnowledge } from "./dal/knowledge";
import { getRules, getStopped } from "./dal/rules";
import { STOPPED_DAYS, STOPPED_PAGE } from "./company-rules";
import { OrgAiTabs } from "./platform-tabs";
import { advancedOf } from "./rules";

const HREF = "/org/ai";
/** The members read to pick an exception: the first page, enough for the companies a template serves. */
const MEMBER_PAGE = { page: 1, size: 100 };

/**
 * `/org/ai`: the AI of the company. What the AI may use (4c, `ai.knowledge`; read only for who manages the billing), its
 * rules and the questions they stopped (4d, `ai.rules`; the rules read only for the others), and for who manages its billing (with the module `credits`): the monthly caps (company, role, person), a summary of what
 * happens when the credits run out, and the level of AI the plan gives. It exists only with companies and the module
 * `ai` (404 otherwise); the backend checks every call again.
 */
export async function OrgAiPage() {
  const { context } = await requireContext();
  const saas = await loadSaas();
  if (context.tenancy !== "multi" || !saas.companies || !hasModule(context, "ai")) notFound();
  const access = await openPage(HREF);
  if (access === null || context.organization === null) return <NoAccess />;
  const session = access.session;
  const billing = hasModule(context, "credits") && can(context, "organization.billing");
  const rulesManager = can(context, "ai.rules");
  // Phase 4: whether its people may use the memory (who decides what the AI may use)
  const memoryLoad = companyMemoryOf(session, context).catch(() => null);
  const [t, knowledge, rules, stopped, caps, tiers, autoPay, packs, members] = await Promise.all([
    getTranslations("ai.page"),
    getKnowledge(session),
    getRules(session),
    rulesManager
      ? getStopped(session, { days: STOPPED_DAYS[1], limit: STOPPED_PAGE, offset: 0 })
      : Promise.resolve(null),
    billing ? getCaps(session) : Promise.resolve(null),
    billing ? getAiTiers(session) : Promise.resolve(null),
    billing ? getAutoPay(session) : Promise.resolve(null),
    billing ? getMyPacks(session) : Promise.resolve(null),
    billing && can(context, "organization.member_read")
      ? listMembers(session, MEMBER_PAGE)
      : Promise.resolve(null),
  ]);
  const memory = await memoryLoad;
  return (
    <OrgFrame href={HREF} context={context}>
      <OrgAiTabs />
      <div className="flex flex-col gap-4">
        {knowledge.ok ? <KnowledgeEditor initial={knowledge.value} /> : <LoadError />}
        {memory === null ? null : <CompanyMemoryCard initial={memory} />}
        {rules.ok ? <RulesEditor initial={rules.value} /> : <LoadError />}
        {stopped === null ? null : stopped.ok ? (
          <StoppedList initial={stopped.value} />
        ) : (
          <LoadError />
        )}
        {caps === null || tiers === null || autoPay === null || packs === null ? null : (
          <CreditsPart
            t={t}
            caps={caps}
            tiers={tiers}
            autoPay={autoPay}
            packs={packs}
            members={members}
            billingModule={hasModule(context, "billing")}
          />
        )}
      </div>
    </OrgFrame>
  );
}

/** The part of the credits (module `credits`, `organization.billing`): the caps, when they run out, the level of AI. */
function CreditsPart({
  t,
  caps,
  tiers,
  autoPay,
  packs,
  members,
  billingModule,
}: {
  t: Awaited<ReturnType<typeof getTranslations<"ai.page">>>;
  caps: Awaited<ReturnType<typeof getCaps>>;
  tiers: Awaited<ReturnType<typeof getAiTiers>>;
  autoPay: Awaited<ReturnType<typeof getAutoPay>>;
  packs: Awaited<ReturnType<typeof getMyPacks>>;
  members: Awaited<ReturnType<typeof listMembers>> | null;
  billingModule: boolean;
}) {
  const unavailable =
    (!caps.ok && caps.error.kind === "http" && caps.error.status === 409) ||
    (caps.ok && !caps.value.enabled);
  const options: MemberOption[] =
    members?.ok === true
      ? members.value.rows.map((row) => ({
          id: row.userId,
          name: `${row.firstName ?? ""} ${row.lastName ?? ""}`.trim(),
          email: row.email ?? "",
          roleCode: row.roleCode,
        }))
      : [];
  const pack =
    autoPay.ok && packs.ok
      ? (packs.value.find((item) => item.id === autoPay.value.packId) ?? null)
      : null;
  // The agency pays the credits of this space: it also chooses the limits and what happens when they run out
  const agency = caps.ok ? caps.value.paidByAgency : null;
  if (agency !== null)
    return (
      <>
        <InlineAlert tone="info">
          <p className="m-0" data-testid="ai-agency-pays">
            {t("agencyPays", { agency })}
          </p>
        </InlineAlert>
        {tiers.ok ? <AiLevel advanced={advancedOf(tiers.value.levels)} billing={false} /> : null}
      </>
    );
  return (
    <>
      <p className="m-0 text-sm text-muted">{t("body")}</p>
      {unavailable ? (
        <InlineAlert tone="info">{t("capsOff")}</InlineAlert>
      ) : caps.ok ? (
        <CapsEditor initial={caps.value} members={options} />
      ) : (
        <LoadError />
      )}
      {autoPay.ok ? <WhenOut autoPay={autoPay.value} packCredits={pack?.credits ?? null} /> : null}
      {tiers.ok ? (
        <AiLevel advanced={advancedOf(tiers.value.levels)} billing={billingModule} />
      ) : null}
    </>
  );
}
