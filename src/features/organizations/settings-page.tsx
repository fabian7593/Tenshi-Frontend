import { AlertTriangle, LifeBuoy } from "lucide-react";
import { getTranslations } from "next-intl/server";
import { Card, CardContent, InlineAlert } from "@/components/ui";
import { can } from "@/lib/session";
import { loadSaas } from "@/features/auth/server";
import { NoAccess, openPage } from "@/features/home";
import type { ReactNode } from "react";
import { OrgFrame } from "./org-pages";
import {
  closeCompanyAction,
  leaveCompanyAction,
  renameCompanyAction,
  undoCloseAction,
} from "./actions/company";
import { CompanyNameForm } from "./components/company-name-form";
import { DangerZone } from "./components/danger-zone";
import { SupportVisits } from "./components/support-visits";
import { blockedBySupport, clockNow, daysUntil } from "./console-rules";
import { previewClose } from "./dal/company";
import { listSupportVisits } from "./dal/console";

/** How many visits the settings page lists (the newest first). */
const VISITS_SHOWN = 25;

/**
 * `/org/settings`: sections one below the other, General (the name), Support visits (who of the platform entered, only
 * where the project allows support and only for who may rename the company) and Danger zone (leave, close and undo).
 * They are not tabs: the company page already has its tabs on top. No branding in this phase. In a support visit the
 * changes are turned off with the reason ("view only", or "not allowed" to close).
 */
export async function CompanySettingsPage({ agency }: { agency?: ReactNode } = {}) {
  const access = await openPage("/org/settings");
  if (access === null) return <NoAccess />;
  const { session, context } = access;
  const organization = context.organization;
  if (organization === null) return <NoAccess />;
  const [t, support, saas] = await Promise.all([
    getTranslations("organizations.settings"),
    getTranslations("organizations.support"),
    loadSaas(),
  ]);
  const mode = context.support?.mode ?? null;
  const reasonOf = (permission: string): string | null => {
    const block = blockedBySupport(mode, permission);
    if (block === null) return null;
    return block === "read_only" ? support("readOnly") : support("notAllowed");
  };
  const canEdit = can(context, "organization.update");
  const editBlocked = reasonOf("organization.update");
  const canClose = can(context, "organization.close");
  // The owner does not leave: it hands the company over or closes it
  const canLeave = context.role.systemKey !== "owner";
  const preview = canClose ? await previewClose(session, organization.id) : null;
  const closesAt = preview !== null && preview.ok ? preview.value.closesAt : null;
  const visits =
    canEdit && saas.supportAccess !== "off"
      ? await listSupportVisits(session, { page: 1, size: VISITS_SHOWN })
      : null;
  return (
    <OrgFrame href="/org/settings" context={context}>
      <section aria-labelledby="settings-general" className="flex flex-col gap-3">
        <h2 id="settings-general" className="font-display text-lg font-semibold">
          {t("general")}
        </h2>
        <Card className="max-w-[560px]">
          <CardContent className="flex flex-col gap-4">
            {canEdit ? null : <p className="m-0 text-sm text-muted">{t("readOnly")}</p>}
            {editBlocked === null ? null : <p className="m-0 text-sm text-muted">{editBlocked}</p>}
            <CompanyNameForm
              action={renameCompanyAction}
              initialName={organization.name}
              submitLabel={t("save")}
              successLabel={t("saved")}
              readOnly={!canEdit || editBlocked !== null}
            />
          </CardContent>
        </Card>
      </section>
      {agency}
      {visits === null ? null : (
        <section
          aria-labelledby="settings-visits"
          className="flex flex-col gap-3"
          data-testid="visits-section"
        >
          <div className="flex flex-col gap-1">
            <h2
              id="settings-visits"
              className="m-0 flex items-center gap-2 font-display text-lg font-semibold"
            >
              <LifeBuoy className="size-5 shrink-0" aria-hidden="true" />
              {support("visits.title")}
            </h2>
            <p className="m-0 max-w-[640px] text-sm text-muted">{support("visits.body")}</p>
          </div>
          {visits.ok ? (
            <SupportVisits rows={visits.value.rows} total={visits.value.total} now={clockNow()} />
          ) : (
            <InlineAlert tone="warning">{support("visits.failed")}</InlineAlert>
          )}
        </section>
      )}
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
            daysLeft={daysUntil(closesAt)}
            canClose={canClose}
            canLeave={canLeave}
            blockedReason={reasonOf("organization.close")}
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
