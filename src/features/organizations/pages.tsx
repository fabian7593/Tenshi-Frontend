import { Hourglass, MailOpen } from "lucide-react";
import { getTranslations } from "next-intl/server";
import { redirect } from "next/navigation";
import { Button, EmptyState, PageHeader, Tabs } from "@/components/ui";
import { can, landingPath, needsCompany } from "@/lib/session";
import { readClosingHidden, readInvitationToken } from "@/lib/session/write";
import { signOutAction } from "@/features/auth";
import { requireContext } from "@/features/auth/server";
import { NoAccess, openPage, pageCrumbs } from "@/features/home";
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
import { ClosingBanner } from "./components/closing-banner";
import { CompanyNameForm } from "./components/company-name-form";
import { DangerZone } from "./components/danger-zone";
import { InvitationCard, InvitationList } from "./components/invitation-card";
import { listMyInvitations, previewClose } from "./dal/company";
import { canHideClosing, isClosingHidden } from "./closing-hidden";

/**
 * `/welcome`: the screen of a person who is in no company yet. One step: name the company. The invitations that wait
 * for the account (the one opened from an email link, then the list of the backend) sit above the form. When the
 * account may not create companies (invite-only apps) it says it waits for one.
 */
export async function WelcomePage() {
  const { session, context } = await requireContext();
  const token = await readInvitationToken();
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
 * `/invitations`: the invitations waiting for an account that already has a company (the same list as the welcome
 * screen). Joining one enters that company. Without any, a friendly empty state.
 */
export async function InvitationsPage() {
  const { session, context } = await requireContext();
  if (context.tenancy !== "multi") return <NoAccess />;
  const [t, items] = await Promise.all([
    getTranslations("organizations.invitations"),
    listMyInvitations(session),
  ]);
  return (
    <>
      <PageHeader
        title={t("title")}
        description={t("description")}
        crumbs={await pageCrumbs("/app", t("title"))}
      />
      <div className="flex max-w-[560px] flex-col gap-3" data-testid="invitations-page">
        {items.length === 0 ? (
          <EmptyState icon={MailOpen} title={t("emptyTitle")} description={t("emptyBody")} />
        ) : (
          <InvitationList items={items} join={joinMyInvitationAction} />
        )}
      </div>
    </>
  );
}

/** Whole days from now to an ISO date (a day started counts as one); `null` without a date. */
function daysUntil(iso: string | null): number | null {
  if (iso === null) return null;
  return Math.max(0, Math.ceil((Date.parse(iso) - Date.now()) / 86_400_000));
}

/** `/org/settings`: General (the name) and Danger zone (leave, close and undo). No branding in this phase. */
export async function CompanySettingsPage() {
  const access = await openPage("/org/settings");
  if (access === null) return <NoAccess />;
  const { session, context } = access;
  const organization = context.organization;
  if (organization === null) return <NoAccess />;
  const t = await getTranslations("organizations.settings");
  const canEdit = can(context, "organization.update");
  const canClose = can(context, "organization.close");
  const preview = canClose ? await previewClose(session, organization.id) : null;
  const closesAt = preview !== null && preview.ok ? preview.value.closesAt : null;
  const daysLeft = daysUntil(closesAt);
  return (
    <>
      <PageHeader
        title={t("title")}
        description={t("description", { name: organization.name })}
        crumbs={await pageCrumbs("/org/settings")}
      />
      <Tabs
        label={t("tabs")}
        items={[
          {
            value: "general",
            label: t("general"),
            content: (
              <div className="flex max-w-md flex-col gap-4">
                {canEdit ? null : <p className="text-sm text-muted">{t("readOnly")}</p>}
                <CompanyNameForm
                  action={renameCompanyAction}
                  initialName={organization.name}
                  submitLabel={t("save")}
                  successLabel={t("saved")}
                  readOnly={!canEdit}
                />
              </div>
            ),
          },
          {
            value: "danger",
            label: t("danger"),
            content: (
              <DangerZone
                companyName={organization.name}
                preview={preview !== null && preview.ok ? preview.value : null}
                previewFailed={preview !== null && !preview.ok}
                daysLeft={daysLeft}
                canClose={canClose}
                canLeave={context.role.systemKey !== "owner"}
                actions={{
                  close: closeCompanyAction,
                  undo: undoCloseAction,
                  leave: leaveCompanyAction,
                }}
              />
            ),
          },
        ]}
      />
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
