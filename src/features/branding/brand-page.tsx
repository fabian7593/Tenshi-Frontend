import { Palette } from "lucide-react";
import { getTranslations } from "next-intl/server";
import { notFound } from "next/navigation";
import { Button, Card, CardContent, CardHeader, CardTitle, LoadError } from "@/components/ui";
import { can } from "@/lib/session";
import { loadSaas, requireContext } from "@/features/auth/server";
import { NoAccess, openPage } from "@/features/home";
import { OrgFrame } from "@/features/organizations";
import Link from "@/components/ui/link";
import { publicConfig } from "../../../tenshi-web.config";
import { removeLogoAction, saveBrandAction } from "./actions";
import { BrandForm } from "./components/brand-form";
import { DomainCard } from "./components/domain-card";
import { getBranding } from "./dal/branding";
import { removeDomainAction, saveDomainAction, verifyDomainAction } from "./domain-actions";

/**
 * `/org/brand`: the logo, name and color of the company with a live preview in both themes, and (white label) its own
 * sign-in address. It exists only where the app turns branding on (404 otherwise). A plan without the feature shows
 * what the plan lacks and "Change plan"; what the company saved is kept and comes back with a plan that has it.
 */
export async function BrandPage() {
  const { context } = await requireContext();
  const saas = await loadSaas();
  if (context.tenancy !== "multi" || !saas.companies || saas.branding === "off") notFound();
  const access = await openPage("/org/brand");
  if (access === null) return <NoAccess />;
  const organization = context.organization;
  if (organization === null) return <NoAccess />;
  const [t, brand] = await Promise.all([getTranslations("branding"), getBranding(access.session)]);
  if (!brand.ok) {
    if (brand.error.kind === "http" && brand.error.status === 404) notFound();
    return (
      <OrgFrame href="/org/brand" context={context}>
        <LoadError />
      </OrgFrame>
    );
  }
  const view = brand.value;
  const billing = context.modules.has("billing");
  return (
    <OrgFrame href="/org/brand" context={context}>
      {view.level === "none" ? (
        <Card data-testid="plan-block">
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Palette className="size-5 shrink-0" aria-hidden="true" />
              {t("plan.title")}
            </CardTitle>
          </CardHeader>
          <CardContent className="flex flex-col items-start gap-3">
            <p className="m-0 text-sm text-muted">
              {view.plan === null ? t("plan.bodyNoName") : t("plan.body", { plan: view.plan })}
            </p>
            {billing ? (
              <Button asChild variant="primary">
                <Link href="/billing/plans">{t("plan.change")}</Link>
              </Button>
            ) : null}
          </CardContent>
        </Card>
      ) : null}
      {view.level === "basic" ? (
        <p className="m-0 text-sm text-muted" data-testid="plan-white-label">
          {view.mode === "white_label" ? t("plan.whiteLabel") : t("plan.whiteLabelOff")}
          {view.mode === "white_label" && billing ? (
            <>
              {" "}
              <Link href="/billing/plans" className="font-semibold underline">
                {t("plan.change")}
              </Link>
            </>
          ) : null}
        </p>
      ) : null}
      {can(context, "organization.update") ? null : (
        <p className="m-0 text-sm text-muted">{t("readOnly")}</p>
      )}
      <BrandForm
        view={view}
        companyName={organization.name}
        appName={publicConfig.brandName}
        canEdit={can(context, "organization.update")}
        action={saveBrandAction}
        removeLogo={removeLogoAction}
      />
      {/* A plan with no branding at all already says it above: one lock, not two */}
      {view.domain === null || (view.level === "none" && view.domain.domain === null) ? null : (
        <DomainCard
          view={view.domain}
          path={view.slug === null ? null : `/o/${view.slug}/sign-in`}
          canEdit={can(context, "organization.update")}
          plansHref={billing ? "/billing/plans" : null}
          actions={{
            save: saveDomainAction,
            verify: verifyDomainAction,
            remove: removeDomainAction,
          }}
        />
      )}
    </OrgFrame>
  );
}
