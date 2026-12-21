import { Hourglass } from "lucide-react";
import { getTranslations } from "next-intl/server";
import { notFound, redirect } from "next/navigation";
import { Button, EmptyState, InlineAlert } from "@/components/ui";
import { oauthErrorCode } from "@/lib/config/oauth";
import { can, landingPath, needsCompany } from "@/lib/session";
import { readSession } from "@/lib/session/server";
import { readClosingHidden, readInvitationToken } from "@/lib/session/write";
import { signOutAction, switchOrganizationAction } from "@/features/auth";
import {
  listOrganizations,
  loadFeatures,
  requireContext,
  requireFrameContext,
} from "@/features/auth/server";
import { currentCompanySite } from "@/features/site/server";
import {
  createCompanyAction,
  dismissInvitationAction,
  joinInvitationAction,
  joinMyInvitationAction,
  hideClosingNoticeAction,
  undoCloseAction,
} from "./actions/company";
import { CompanyList, type CompanyListItem } from "./components/company-list";
import { ClosingBanner } from "./components/closing-banner";
import { CompanyNameForm } from "./components/company-name-form";
import { InvitationCard, InvitationList } from "./components/invitation-card";
import { SignedOutInvitation } from "./components/signed-out-invitation";
import { blockedBySupport } from "./console-rules";
import { readLinkInvitation } from "./dal/link-invitation";
import { showsLinkCard } from "./link-invitation-rules";
import { listMyInvitations } from "./dal/company";
import { canHideClosing, isClosingHidden } from "./closing-hidden";
import { WelcomeAtCompany } from "./welcome-at-company";

/**
 * `/welcome`: the screen of a person who is in no company yet. One step: name the company. The invitations that wait
 * for the account (the one opened from an email link, then the list of the backend) sit above the form. When the
 * account may not create companies (invite-only apps) it says it waits for one. A person whose only companies are
 * suspended lands here too (the login enters no suspended company): the page says so, with the reason for the owner.
 */
export async function WelcomePage({ oauth }: { oauth?: string } = {}) {
  const site = await currentCompanySite();
  if (site !== null) return <WelcomeAtCompany site={site} />;
  const token = await readInvitationToken();
  // Not signed in, with the link of an invitation in hand: sign in (or create the account) to join
  if (token !== null && (await readSession()) === null) {
    const [features, invitation] = await Promise.all([loadFeatures(), readLinkInvitation(token)]);
    return (
      <SignedOutInvitation
        invitation={invitation}
        providers={features.oauthProviders}
        registration={features.REGISTRATION}
        oauthError={oauth === undefined ? undefined : oauthErrorCode(oauth)}
      />
    );
  }
  const { session, context } = await requireContext();
  // Whoever already works in a company (or runs the platform) has nothing to do here, unless an invitation waits
  if (!needsCompany(context) && token === null) return redirect(landingPath(context));
  // Whoever already works somewhere came only for the invitation: no form to start a company, and a way to go on
  const outside = needsCompany(context);
  const [t, listed, mine, invitation] = await Promise.all([
    getTranslations("organizations.welcome"),
    listMyInvitations(session),
    listOrganizations(session, { withOnHold: true }),
    token === null ? null : readLinkInvitation(token),
  ]);
  const suspended = mine.ok ? mine.value.filter((company) => company.suspended) : [];
  // Companies they may enter again (their access came back after they signed in), or why they cannot
  const others = outside && mine.ok ? mine.value.filter((company) => !company.suspended) : [];
  const canCreate = outside && context.canCreateOrganization;
  // A proven account gets every pending invitation to its email in the list, the one of the link included: the card of
  // the link is for any other one (an unproven email can join only with the token; a link may no longer work)
  const linkCard = showsLinkCard(invitation, listed);
  const hasInvitations = linkCard || listed.length > 0;
  return (
    <div className="mx-auto flex w-full max-w-[460px] flex-col gap-6">
      {suspended.map((company) => (
        <InlineAlert key={company.id} tone="warning">
          <div className="flex flex-col gap-1" data-testid="welcome-suspended">
            <strong className="font-semibold">{t("suspendedTitle", { name: company.name })}</strong>
            <span>{t("suspendedBody")}</span>
            {company.suspendedReason ? (
              <span className="break-words text-muted">
                {t("suspendedReason", { reason: company.suspendedReason })}
              </span>
            ) : null}
          </div>
        </InlineAlert>
      ))}
      {others.length > 0 ? (
        <section aria-labelledby="yours-title" className="flex flex-col gap-3">
          <h1 id="yours-title" className="font-display text-[22px] font-semibold">
            {t("yours")}
          </h1>
          <CompanyList items={others} enter={switchOrganizationAction} />
        </section>
      ) : null}
      {hasInvitations ? (
        <section aria-labelledby="waiting-title" className="flex flex-col gap-3">
          {canCreate ? (
            <p id="waiting-title" className="m-0 text-xs text-muted">
              {t("waitingForYou")}
            </p>
          ) : (
            <h1 id="waiting-title" className="font-display text-[26px] font-semibold">
              {t("waitingForYou")}
            </h1>
          )}
          {linkCard && invitation !== null ? (
            <InvitationCard
              invitation={invitation}
              email={context.user.email}
              join={joinInvitationAction}
              dismiss={dismissInvitationAction}
              signOut={signOutAction}
            />
          ) : null}
          <InvitationList items={listed} join={joinMyInvitationAction} />
        </section>
      ) : null}
      {hasInvitations && canCreate ? (
        <div
          role="separator"
          className="flex items-center gap-3 text-xs text-muted before:h-px before:flex-1 before:bg-border after:h-px after:flex-1 after:bg-border"
        >
          {t("orStart")}
        </div>
      ) : null}
      {canCreate ? (
        <div className="flex flex-col gap-5 rounded-lg border border-border bg-gradient-to-br from-accent-soft to-transparent p-6">
          <div className="flex flex-col gap-1">
            <h1 className="font-display text-[22px] font-semibold">{t("title")}</h1>
            <p className="text-sm text-muted">{t("subtitle")}</p>
          </div>
          <CompanyNameForm action={createCompanyAction} submitLabel={t("create")} />
        </div>
      ) : hasInvitations || suspended.length > 0 || others.length > 0 ? null : (
        <>
          <div className="flex flex-col gap-2">
            <h1 className="font-display text-[26px] font-semibold">{t("waitingTitle")}</h1>
            <p className="text-[15px] text-muted">
              {context.createOrganizationDenied === "organization_limit"
                ? t("limitBody")
                : t("waitingBody")}
            </p>
          </div>
          <EmptyState
            icon={Hourglass}
            title={t("waitingEmptyTitle")}
            description={t("waitingEmptyBody")}
          />
        </>
      )}
      {outside ? null : (
        <form action={dismissInvitationAction} className="flex justify-center">
          <Button type="submit" variant="secondary">
            {context.organization === null
              ? t("goHome")
              : t("goOn", { company: context.organization.name })}
          </Button>
        </form>
      )}
      <form action={signOutAction} className="flex justify-center">
        <Button type="submit" variant="ghost">
          {t("signOut")}
        </Button>
      </form>
    </div>
  );
}

/**
 * `/account/companies`: the tab "Companies" of the account (multi-tenant only). The companies of the person (the same
 * list as the switcher) and, below, the invitations that wait for the account, the same list as the welcome screen.
 * Joining one enters that company. The switcher links to the `#invitations` anchor. `pausedNotice`: the person tried
 * to enter a client space its agency paused (`409 workspace_paused`) and is told why, here, in their account.
 * `refusedNotice`: any other company they could not enter (their access ended while the list was open).
 */
export async function AccountCompaniesPage({
  pausedNotice = false,
  refusedNotice = false,
}: {
  pausedNotice?: boolean;
  refusedNotice?: boolean;
}) {
  const { session, context } = await requireContext();
  if (context.tenancy !== "multi") notFound();
  // At the own domain of a company the two lists are only of that site
  const site = await currentCompanySite();
  const [t, listed, mine] = await Promise.all([
    getTranslations("organizations.companiesTab"),
    listMyInvitations(session, site?.organizationId ?? null),
    listOrganizations(session, { withOnHold: true }),
  ]);
  let companies: CompanyListItem[] = mine.ok ? mine.value : [];
  if (context.organization !== null && companies.every((item) => !item.current)) {
    companies = [
      ...companies,
      {
        id: context.organization.id,
        name: context.organization.name,
        role: context.organization.role,
        roleName: context.role.name,
        current: true,
      },
    ];
  }
  return (
    <>
      <section aria-labelledby="my-companies-title" className="flex flex-col gap-3">
        <h2 id="my-companies-title" className="font-display text-lg font-semibold">
          {t("mineTitle")}
        </h2>
        {pausedNotice ? (
          <InlineAlert tone="warning">
            <span data-testid="paused-notice">{t("pausedNotice")}</span>
          </InlineAlert>
        ) : null}
        {refusedNotice ? (
          <InlineAlert tone="warning">
            <span data-testid="refused-notice">{t("refusedNotice")}</span>
          </InlineAlert>
        ) : null}
        <CompanyList items={companies} enter={switchOrganizationAction} />
      </section>
      <section
        id="invitations"
        aria-labelledby="pending-title"
        className="flex scroll-mt-6 flex-col gap-3"
      >
        <h2 id="pending-title" className="font-display text-lg font-semibold">
          {t("pendingTitle")}
          {listed.length > 0 ? ` (${String(listed.length)})` : ""}
        </h2>
        {listed.length === 0 ? (
          <p className="m-0 text-sm text-muted" data-testid="no-invitations">
            {t("none")}
          </p>
        ) : (
          <InvitationList items={listed} join={joinMyInvitationAction} />
        )}
      </section>
    </>
  );
}

/** Whether the closing notice stays hidden (the person hid this date) and whether it may still be hidden. */
async function closingVisibility(
  organizationId: string,
  closesAt: string,
): Promise<{ hidden: boolean; canHide: boolean }> {
  const now = Date.now();
  const stamp = await readClosingHidden(organizationId);
  return { hidden: isClosingHidden(closesAt, stamp, now), canHide: canHideClosing(closesAt, now) };
}

/**
 * The banner of a company whose closing is scheduled, above every page of the company. Every member sees it (the date
 * comes in `/me/context`); only who holds `organization.close` gets the button that undoes it. The X hides it for that
 * company and that date (a cookie the server reads, so it does not flicker); in the last 7 days there is no X. Part of
 * the frame: the gate of the terms is decided by the page.
 */
export async function ClosingNotice() {
  const { context } = await requireFrameContext();
  const organization = context.organization;
  if (organization === null || organization.closesAt === null) return null;
  const { hidden, canHide } = await closingVisibility(organization.id, organization.closesAt);
  if (hidden) return null;
  return (
    <ClosingBanner
      key={`${organization.id}-${organization.closesAt}`}
      companyName={organization.name}
      closesAt={organization.closesAt}
      undo={
        can(context, "organization.close") &&
        blockedBySupport(context.support?.mode ?? null, "organization.close") === null
          ? undoCloseAction
          : undefined
      }
      hide={canHide ? hideClosingNoticeAction : undefined}
    />
  );
}
