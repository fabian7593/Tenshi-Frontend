import { getTranslations } from "next-intl/server";
import { notFound } from "next/navigation";
import { InlineAlert, LoadError } from "@/components/ui";
import { can, hasModule } from "@/lib/session";
import { loadSaas, requireContext } from "@/features/auth/server";
import { getMyPacks } from "@/features/credits/server";
import { NoAccess, openPage } from "@/features/home";
import { OrgFrame } from "@/features/organizations";
import { listMembers } from "@/features/organizations/server";
import { AiLevel } from "./components/ai-level";
import { CapsEditor } from "./components/caps-editor";
import type { MemberOption } from "./components/exceptions";
import { WhenOut } from "./components/when-out";
import { getAiTiers } from "./dal/ai";
import { getAutoPay, getCaps } from "./dal/caps";
import { advancedOf } from "./rules";

const HREF = "/org/ai";
/** The members read to pick an exception: the first page, enough for the companies a template serves. */
const MEMBER_PAGE = { page: 1, size: 100 };

/**
 * `/org/ai`: the AI of the company for who manages its billing. The monthly caps (company, role, person), a summary of
 * what happens when the credits run out, and the level of AI the plan gives. It exists only with companies and the
 * modules `ai` and `credits` (404 otherwise); the backend checks every call again.
 */
export async function OrgAiPage() {
  const { context } = await requireContext();
  const saas = await loadSaas();
  const on = hasModule(context, "ai") && hasModule(context, "credits");
  if (context.tenancy !== "multi" || !saas.companies || !on) notFound();
  const access = await openPage(HREF);
  if (access === null || context.organization === null) return <NoAccess />;
  const session = access.session;
  const [t, caps, tiers, autoPay, packs, members] = await Promise.all([
    getTranslations("ai.page"),
    getCaps(session),
    getAiTiers(session),
    getAutoPay(session),
    getMyPacks(session),
    can(context, "organization.member_read")
      ? listMembers(session, MEMBER_PAGE)
      : Promise.resolve(null),
  ]);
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
  return (
    <OrgFrame href={HREF} context={context}>
      <div className="flex flex-col gap-4">
        <p className="m-0 text-sm text-muted">{t("body")}</p>
        {unavailable ? (
          <InlineAlert tone="info">{t("capsOff")}</InlineAlert>
        ) : caps.ok ? (
          <CapsEditor initial={caps.value} members={options} />
        ) : (
          <LoadError />
        )}
        {autoPay.ok ? (
          <WhenOut autoPay={autoPay.value} packCredits={pack?.credits ?? null} />
        ) : null}
        {tiers.ok ? (
          <AiLevel advanced={advancedOf(tiers.value)} billing={hasModule(context, "billing")} />
        ) : null}
      </div>
    </OrgFrame>
  );
}
