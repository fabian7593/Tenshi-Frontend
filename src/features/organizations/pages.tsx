import { AlertTriangle, Hourglass } from "lucide-react";
import { getTranslations } from "next-intl/server";
import { notFound, redirect } from "next/navigation";
import { Button, Card, CardContent, EmptyState } from "@/components/ui";
import { oauthErrorCode } from "@/lib/config/oauth";
import { can, landingPath, needsCompany } from "@/lib/session";
import { readSession } from "@/lib/session/server";
import { readClosingHidden, readInvitationToken } from "@/lib/session/write";
import { signOutAction, switchOrganizationAction } from "@/features/auth";
import { listOrganizations, loadFeatures, requireContext } from "@/features/auth/server";
import { NoAccess, openPage } from "@/features/home";
import { OrgFrame } from "./org-pages";
import {
  closeCompanyAction,
  createCompanyAction,
  dismissInvitationAction,
  joinInvitationAction,
  joinMyInvitationAction,
  leaveCompanyAction,
  renameCompanyAction,
  hideClosingNoticeAction,
  undoCloseAction,
} from "./actions/company";
import { CompanyList, type CompanyListItem } from "./components/company-list";
import { ClosingBanner } from "./components/closing-banner";
import { CompanyNameForm } from "./components/company-name-form";
import { DangerZone } from "./components/danger-zone";
import { InvitationCard, InvitationList } from "./components/invitation-card";
import { SignedOutInvitation } from "./components/signed-out-invitation";
import { listMyInvitations, previewClose } from "./dal/company";
import { canHideClosing, isClosingHidden } from "./closing-hidden";

/**
 * `/welcome`: the screen of a person who is in no company yet. One step: name the company. The invitations that wait
 * for the account (the one opened from an email link, then the list of the backend) sit above the form. When the
 * account may not create companies (invite-only apps) it says it waits for one.
 */
export async function WelcomePage({ oauth }: { oauth?: string } = {}) {
  const token = await readInvitationToken();
  // Not signed in, with the link of an invitation in hand: sign in (or create the account) to join
  if (token !== null && (await readSession()) === null) {
    const features = await loadFeatures();
    return (
      <SignedOutInvitation
        providers={features.oauthProviders}
        registration={features.REGISTRATION}
        oauthError={oauth === undefined ? undefined : oauthErrorCode(oauth)}
      />
    );
  }
  const { session, context } = await requireContext();
  // Whoever already works in a company (or runs the platform) has nothing to do here, unless an invitation waits
  if (!needsCompany(context) && token === null) return redirect(landingPath(context));
  const [t, listed] = await Promise.all([
    getTranslations("organizations.welcome"),
    listMyInvitations(session),
  ]);
  const canCreate = context.canCreateOrganization;
  // A proven account gets every pending invitation to its email in the list, the one of the link included: the card of
  // the link is only for an account whose list is empty (an unproven email can join only with the token)
  const linkCard = token !== null && listed.length === 0;
  const hasInvitations = linkCard || listed.length > 0;
  return (
    <div className="mx-auto flex w-full max-w-[460px] flex-col gap-6">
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
          {linkCard ? (
            <InvitationCard join={joinInvitationAction} dismiss={dismissInvitationAction} />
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
      ) : hasInvitations ? null : (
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
 * Joining one enters that company. The switcher links to the `#invitations` anchor.
 */
export async function AccountCompaniesPage() {
  const { session, context } = await requireContext();
  if (context.tenancy !== "multi") notFound();
  const [t, listed, mine] = await Promise.all([
    getTranslations("organizations.companiesTab"),
    listMyInvitations(session),
    listOrganizations(session),
  ]);
  let companies: CompanyListItem[] = mine.ok ? mine.value : [];
  if (context.organization !== null && companies.every((item) => !item.current)) {
    companies = [
      ...companies,
      {
        id: context.organization.id,
        name: context.organization.name,
        role: context.organization.role,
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

/** Whole days from now to an ISO date (a day started counts as one); `null` without a date. */
function daysUntil(iso: string | null): number | null {
  if (iso === null) return null;
  return Math.max(0, Math.ceil((Date.parse(iso) - Date.now()) / 86_400_000));
}

/**
 * `/org/settings`: two sections one below the other, General (the name) and Danger zone (leave, close and undo). They
 * are not tabs: the company page already has its tabs on top. No branding in this phase.
 */
export async function CompanySettingsPage() {
  const access = await openPage("/org/settings");
  if (access === null) return <NoAccess />;
  const { session, context } = access;
  const organization = context.organization;
  if (organization === null) return <NoAccess />;
  const t = await getTranslations("organizations.settings");
  const canEdit = can(context, "organization.update");
  const canClose = can(context, "organization.close");
  // The owner does not leave: it hands the company over or closes it
  const canLeave = context.role.systemKey !== "owner";
  const preview = canClose ? await previewClose(session, organization.id) : null;
  const closesAt = preview !== null && preview.ok ? preview.value.closesAt : null;
  const daysLeft = daysUntil(closesAt);
  return (
    <OrgFrame href="/org/settings" context={context}>
      <section aria-labelledby="settings-general" className="flex flex-col gap-3">
        <h2 id="settings-general" className="font-display text-lg font-semibold">
          {t("general")}
        </h2>
        <Card className="max-w-[560px]">
          <CardContent className="flex flex-col gap-4">
            {canEdit ? null : <p className="m-0 text-sm text-muted">{t("readOnly")}</p>}
            <CompanyNameForm
              action={renameCompanyAction}
              initialName={organization.name}
              submitLabel={t("save")}
              successLabel={t("saved")}
              readOnly={!canEdit}
            />
          </CardContent>
        </Card>
      </section>
      {canClose || canLeave ? (
        // A line and a red heading set it apart, so nobody takes it for part of General
        <section
          aria-labelledby="settings-danger"
          className="mt-4 flex flex-col gap-3 border-t border-border pt-8"
          data-testid="danger-section"
        >
          <div className="flex flex-col gap-1">
            <h2
              id="settings-danger"
              className="m-0 flex items-center gap-2 font-display text-lg font-semibold text-danger"
            >
              <AlertTriangle className="size-5 shrink-0" aria-hidden="true" />
              {t("danger")}
            </h2>
            <p className="m-0 text-sm text-muted">{t("dangerBody")}</p>
          </div>
          <DangerZone
            companyName={organization.name}
            preview={preview !== null && preview.ok ? preview.value : null}
            previewFailed={preview !== null && !preview.ok}
            daysLeft={daysLeft}
            canClose={canClose}
            canLeave={canLeave}
            actions={{
              close: closeCompanyAction,
              undo: undoCloseAction,
              leave: leaveCompanyAction,
            }}
          />
        </section>
      ) : null}
    </OrgFrame>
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
 * company and that date (a cookie the server reads, so it does not flicker); in the last 7 days there is no X.
 */
export async function ClosingNotice() {
  const { context } = await requireContext();
  const organization = context.organization;
  if (organization === null || organization.closesAt === null) return null;
  const { hidden, canHide } = await closingVisibility(organization.id, organization.closesAt);
  if (hidden) return null;
  return (
    <ClosingBanner
      key={`${organization.id}-${organization.closesAt}`}
      companyName={organization.name}
      closesAt={organization.closesAt}
      undo={can(context, "organization.close") ? undoCloseAction : undefined}
      hide={canHide ? hideClosingNoticeAction : undefined}
    />
  );
}
