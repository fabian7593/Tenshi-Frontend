import { Users } from "lucide-react";
import { getTranslations } from "next-intl/server";
import { notFound, redirect } from "next/navigation";
import type { ReactNode } from "react";
import { EmptyState, PageHeader, TabNav } from "@/components/ui";
import { can, canOpen, type SessionContext } from "@/lib/session";
import { parseTableState, toBackendQuery, type SearchParams } from "@/lib/table";
import { clientsTabsShow } from "@/features/agency/server";
import { loadBilling, loadSaas, requireContext } from "@/features/auth/server";
import { SeatOffer } from "@/features/billing";
import { loadSeatOffer } from "@/features/billing/server";
import { NoAccess, moreTabs, openPage, pageCrumbs } from "@/features/home";
import { allNav } from "@/features/navigation";
import { InvitationsTable, type InvitationView } from "./components/invitations-table";
import { InviteForm } from "./components/invite-form";
import { MembersTable, type MemberView } from "./components/members-table";
import { SeatsCard } from "./components/seats-card";
import { countPending, listInvitations } from "./dal/invitations";
import { listMembers, listRoles } from "./dal/members";
import { loadSeats } from "./dal/seats";
import { INVITATIONS_TABLE } from "./invitations-rules";
import {
  MEMBERS_TABLE,
  canManageMember,
  canTransferTo,
  firstOrgTab,
  isAlone,
  isSelf,
  memberEmail,
  memberName,
  offeredRoles,
  orgTabs,
  visibleRoleName,
} from "./members-rules";
import { canInviteMore, memberCount, seatLevel, type SeatUsage } from "./seat-meter";

/**
 * The frame of the company area: the name of the company, and the tabs the person may open (Members, Invitations, Roles
 * and Settings; each appears only with its permission). The pages of the tabs sit inside it.
 */
export async function OrgFrame({
  href,
  context,
  children,
}: {
  href: string;
  context: SessionContext;
  children: ReactNode;
}) {
  const t = await getTranslations("organizations.area");
  const name = context.organization?.name ?? "";
  const saas = await loadSaas();
  const tabs = orgTabs(context, saas.customRoles);
  const inCompany = context.tenancy === "multi" && context.organization !== null;
  // The tabs of the brand and of the agency exist only where the app turns them on
  const brand = inCompany && saas.branding !== "off" && can(context, "organization.update");
  // The AI of the company (phase 3): its settings, or only its use for who may see nothing else of it
  const ai = inCompany
    ? ["/org/ai", "/org/ai/usage"].find((page) => canOpen(allNav, context, page))
    : undefined;
  // A company with no client yet is not an agency to the backend, and still creates its first one from here
  const clients =
    inCompany && (await clientsTabsShow((await requireContext()).session, context, saas));
  // The tabs this frame draws by hand; a feature adds its own in its nav.ts (parent "org.home")
  const drawn = [
    "/org/members",
    "/org/invitations",
    "/org/roles",
    "/org/clients",
    "/org/team-access",
    "/org/brand",
    "/org/ai",
    "/org/ai/usage",
    "/org/settings",
  ];
  const more = inCompany ? await moreTabs("org.home", context, drawn) : [];
  const items = [
    ...(tabs.members ? [{ href: "/org/members", label: t("members") }] : []),
    ...(tabs.invitations ? [{ href: "/org/invitations", label: t("invitations") }] : []),
    ...(tabs.roles ? [{ href: "/org/roles", label: t("roles") }] : []),
    ...(clients ? [{ href: "/org/clients", label: t("clients") }] : []),
    // Who of the team enters which client: only with a client to enter (the first one makes the company an agency)
    ...(clients && context.organization?.kind === "agency"
      ? [{ href: "/org/team-access", label: t("teamAccess") }]
      : []),
    ...(brand ? [{ href: "/org/brand", label: t("brand") }] : []),
    ...(ai === undefined ? [] : [{ href: ai, label: t("ai") }]),
    ...more,
    ...(tabs.settings ? [{ href: "/org/settings", label: t("settings") }] : []),
  ];
  return (
    <>
      <PageHeader
        title={name}
        description={t("description", { name })}
        crumbs={await pageCrumbs(href)}
      />
      <TabNav items={items} label={t("tabs")} />
      {children}
    </>
  );
}

/**
 * `/org`: goes to the first tab the person may open; a person who may open none (or no company) has no access. Like
 * the tabs, it does not exist in a single-company app (404).
 */
export async function OrgHomePage() {
  const { access } = await openOrgPage("/org");
  if (access === null) return <NoAccess />;
  const target = firstOrgTab(access.context, (await loadSaas()).customRoles);
  return target === null ? <NoAccess /> : redirect(target);
}

/**
 * The person's own context for a page of the area, or `null` for "no access". Single-company apps have no such page,
 * and the roles pages do not exist where each company does not edit its roles (`needsCustomRoles`): both are 404.
 */
export async function openOrgPage(href: string, needsCustomRoles = false) {
  const { context } = await requireContext();
  const saas = await loadSaas();
  if (context.tenancy !== "multi" || !saas.companies) notFound();
  if (needsCustomRoles && !saas.customRoles) notFound();
  return { access: await openPage(href), seatsOn: saas.seats };
}

type Access = NonNullable<Awaited<ReturnType<typeof openPage>>>;

/**
 * In a plan paid per person with no seat left, "Buy 1 more seat" with its price (or whom to ask), right where the person
 * wanted to invite. `null` in any other case: the card says what to do with its own text.
 */
async function seatOfferOf(access: Access, seats: SeatUsage | null): Promise<ReactNode> {
  if (seats?.perSeat !== true || seatLevel(seats) !== "full") return null;
  const offer = await loadSeatOffer(access.session, access.context);
  return offer === null ? null : <SeatOffer offer={offer} />;
}

/**
 * `/org/members`: the seats meter with "Invite", and the table of the people of the company. Who sees what: reading
 * needs `organization.member_read`; the menu of a row only holds what `organization.member_manage` (and the level of
 * the person) allows, and the backend checks it again.
 */
export async function MembersPage({ searchParams }: { searchParams: Promise<SearchParams> }) {
  const { access, seatsOn } = await openOrgPage("/org/members");
  if (access === null) return <NoAccess />;
  const { session, context } = access;
  const organization = context.organization;
  if (organization === null) return <NoAccess />;
  const state = parseTableState(await searchParams, MEMBERS_TABLE);
  const canInvite = can(context, "organization.invite");
  const [members, roles, seats, waiting, billing, t] = await Promise.all([
    listMembers(session, toBackendQuery(state)),
    listRoles(session),
    seatsOn ? loadSeats(session) : null,
    seatsOn ? countPending(session) : null,
    loadBilling(),
    getTranslations("organizations"),
  ]);
  const failed = !members.ok || !roles.ok;
  const page = members.ok ? members.value : { rows: [], total: 0 };
  const known = roles.ok ? roles.value : [];
  const views: MemberView[] = page.rows.map((row) => ({
    id: row.id,
    name: memberName(row) ?? t("members.deletedAccount"),
    email: memberEmail(row),
    roleCode: row.roleCode,
    roleName: visibleRoleName(known, row.roleCode),
    since: row.since,
    isSelf: isSelf(row, context),
    suspended: row.status === "suspended",
    pausedByPlan: row.pausedByPlan,
    canManage: canManageMember(row, known, context),
    canTransfer: canTransferTo(row, context),
  }));
  const offered = offeredRoles(known, context.role.level);
  const alone = isAlone(page.rows, page.total, state, context);
  return (
    <OrgFrame href="/org/members" context={context}>
      <SeatsCard
        usage={seats}
        members={memberCount(seats, waiting)}
        invited={waiting}
        invite={canInvite ? "/org/invitations#invite" : null}
        offer={await seatOfferOf(access, seats)}
      />
      {alone && canInvite ? (
        <InviteForm
          title={t("members.alone.title")}
          description={t("members.alone.body", { name: organization.name })}
          companyName={organization.name}
          roles={offered}
          waiting={!canInviteMore(seats)}
          testId="alone"
        />
      ) : null}
      <MembersTable
        rows={views}
        total={page.total}
        state={state}
        offered={offered}
        roleFilter={known}
        companyName={organization.name}
        savedCards={billing.paymentMethods}
        error={failed}
      />
    </OrgFrame>
  );
}

/**
 * `/org/invitations`: the seats meter, the form to invite, and the invitations the company sent with their state.
 * Needs `organization.invite`. With no seat left in a plan paid per person there is one thing to do, buying a seat, so the
 * form waits until there is one.
 */
export async function InvitationsPage({ searchParams }: { searchParams: Promise<SearchParams> }) {
  const { access, seatsOn } = await openOrgPage("/org/invitations");
  if (access === null) return <NoAccess />;
  const { session, context } = access;
  const companyName = context.organization?.name ?? "";
  const state = parseTableState(await searchParams, INVITATIONS_TABLE);
  const [list, roles, seats, waiting, t] = await Promise.all([
    listInvitations(session, toBackendQuery(state)),
    listRoles(session),
    seatsOn ? loadSeats(session) : null,
    seatsOn ? countPending(session) : null,
    getTranslations("organizations"),
  ]);
  const known = roles.ok ? roles.value : [];
  const views: InvitationView[] = (list.ok ? list.value.rows : []).map((row) => ({
    id: row.id,
    email: row.email,
    roleName: visibleRoleName(known, row.roleCode),
    status: row.status,
    expiresAt: row.expiresAt,
    invitedBy: row.invitedByName ?? "",
    canResend: row.canResend,
  }));
  const offer = await seatOfferOf(access, seats);
  return (
    <OrgFrame href="/org/invitations" context={context}>
      <SeatsCard
        usage={seats}
        members={memberCount(seats, waiting)}
        invited={waiting}
        invite="/org/invitations#invite"
        offer={offer}
      />
      <InviteForm
        title={t("invitations.inviteTitle", { company: companyName })}
        companyName={companyName}
        roles={offeredRoles(known, context.role.level)}
        disabledReason={seatLevel(seats) === "full" ? t("seats.fullTitle") : undefined}
        waiting={offer !== null}
      />
      {list.ok &&
      list.value.total === 0 &&
      state.q === "" &&
      Object.keys(state.filters).length === 0 ? (
        <EmptyState
          icon={Users}
          title={t("invitations.empty.title")}
          description={t("invitations.empty.body")}
        />
      ) : (
        <InvitationsTable
          rows={views}
          total={list.ok ? list.value.total : 0}
          state={state}
          companyName={companyName}
          error={!list.ok}
        />
      )}
    </OrgFrame>
  );
}
