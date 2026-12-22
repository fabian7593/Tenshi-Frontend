import type { ReactNode } from "react";
import { getTranslations } from "next-intl/server";
import { Button, InlineAlert, PageHeader, TabNav } from "@/components/ui";
import Link from "@/components/ui/link";
import { hasModule, needsCompany } from "@/lib/session";
import { MY_USAGE_HREF, canSeeMyUsage } from "@/features/ai-usage";
import { moreTabs } from "@/features/home";
import { AccountCrumbs } from "./account-crumbs";
import { loadFeatures, loadOAuthProviders, requireContext } from "@/features/auth/server";

/** Frame of every account page: the title and the tabs of its sections. */
export async function AccountLayout({ children }: { children: ReactNode }) {
  const [t, shell, { context }, features, offered] = await Promise.all([
    getTranslations("account"),
    getTranslations("shell"),
    requireContext(),
    loadFeatures(),
    loadOAuthProviders(),
  ]);
  // Without a provider to connect the page would be empty, and nothing on it could be done
  const providers = hasModule(context, "oauth") ? offered : [];
  // The tabs this frame draws by hand; a feature adds its own in its nav.ts (parent "account.home")
  const drawn = [
    "/account",
    "/account/security",
    "/account/sessions",
    "/account/connected",
    "/account/companies",
    MY_USAGE_HREF,
    "/account/notifications",
    "/account/preferences",
    "/account/privacy",
  ];
  const more = await moreTabs("account.home", context, drawn);
  const items = [
    { href: "/account", label: t("tabs.profile"), exact: true },
    { href: "/account/security", label: t("tabs.security") },
    ...(features.SESSIONS_PAGE ? [{ href: "/account/sessions", label: t("tabs.sessions") }] : []),
    ...(providers.length > 0 ? [{ href: "/account/connected", label: t("tabs.connected") }] : []),
    ...(context.tenancy === "multi"
      ? [
          {
            href: "/account/companies",
            label: t("tabs.companies"),
            ...(context.pendingInvitations > 0
              ? {
                  badge: {
                    count: context.pendingInvitations,
                    label: t("tabs.companiesPending", { count: context.pendingInvitations }),
                  },
                }
              : {}),
          },
        ]
      : []),
    ...(canSeeMyUsage(context) ? [{ href: MY_USAGE_HREF, label: t("tabs.ai") }] : []),
    ...more,
    { href: "/account/notifications", label: t("tabs.notifications") },
    { href: "/account/preferences", label: t("tabs.preferences") },
    ...(features.PRIVACY_PAGE ? [{ href: "/account/privacy", label: t("tabs.privacy") }] : []),
  ];
  return (
    <>
      <PageHeader
        title={t("title")}
        description={t("description")}
        trail={
          <AccountCrumbs
            label={shell("breadcrumb")}
            area={shell("areas.account")}
            backLabel={shell("backTo", { name: shell("areas.account") })}
            tabs={items}
          />
        }
      />
      <TabNav items={items} label={t("tabs.label")} />
      <div className="flex max-w-3xl flex-col gap-5">
        {needsCompany(context) ? (
          // The whole account is open without a company; creating or joining one is offered here, never instead of it
          <InlineAlert tone="info">
            <div className="flex flex-col items-start gap-3 sm:flex-row sm:items-center sm:justify-between">
              <span>
                {t(context.canCreateOrganization ? "noCompany.create" : "noCompany.wait")}
              </span>
              <Button asChild variant="secondary" size="sm">
                <Link href="/welcome">
                  {t(
                    context.canCreateOrganization
                      ? "noCompany.createAction"
                      : "noCompany.waitAction",
                  )}
                </Link>
              </Button>
            </div>
          </InlineAlert>
        ) : null}
        {children}
      </div>
    </>
  );
}
