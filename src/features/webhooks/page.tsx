import { getTranslations } from "next-intl/server";
import { notFound } from "next/navigation";
import { LoadError, PageHeader } from "@/components/ui";
import { hasModule } from "@/lib/session";
import { requireContext } from "@/features/auth/server";
import { NoAccess, openPage, pageCrumbs } from "@/features/home";
import { OrgFrame } from "@/features/organizations";
import { WebhooksBoard } from "./components/webhooks-board";
import { getWebhooks } from "./dal/webhooks";
import { ACCOUNT_WEBHOOKS_HREF, ORG_WEBHOOKS_HREF, PLATFORM_WEBHOOKS_HREF } from "./nav";

/** The three places of the webhooks: a tab of the company, Integrations of the platform, a tab of the account. */
export type WebhooksPlace = "org" | "platform" | "account";

const HREFS: Record<WebhooksPlace, string> = {
  org: ORG_WEBHOOKS_HREF,
  platform: PLATFORM_WEBHOOKS_HREF,
  account: ACCOUNT_WEBHOOKS_HREF,
};

/**
 * `/org/webhooks`, `/platform/webhooks` and `/account/webhooks`: the destinations of the company entered, of the
 * platform (every company, only the super admin), or of a person in a SaaS without companies.
 */
export async function WebhooksPage({ place }: { place: WebhooksPlace }) {
  const { context } = await requireContext();
  if (!hasModule(context, "webhooks")) notFound();
  // A company tab does not exist without companies, and the account tab does not exist with them
  if (place === "org" && context.tenancy !== "multi") notFound();
  if (place === "account" && context.tenancy !== "single") notFound();
  const href = HREFS[place];
  const access = await openPage(href);
  if (access === null) return <NoAccess />;
  const platform = place === "platform";
  const [t, view] = await Promise.all([
    getTranslations("webhooks"),
    getWebhooks(access.session, platform),
  ]);
  const board = view.ok ? (
    <WebhooksBoard view={view.value} platform={platform} billing={hasModule(context, "billing")} />
  ) : (
    <LoadError />
  );
  if (place === "org")
    return (
      <OrgFrame href={href} context={context}>
        <p className="m-0 max-w-3xl text-sm text-muted">{t("subtitle.organization")}</p>
        {board}
      </OrgFrame>
    );
  if (place === "account")
    return (
      <section className="flex flex-col gap-4" aria-labelledby="webhooks-title">
        <div className="flex flex-col gap-1">
          <h2 id="webhooks-title" className="m-0 text-lg font-semibold">
            {t("title")}
          </h2>
          <p className="m-0 text-sm text-muted">{t("subtitle.personal")}</p>
        </div>
        {board}
      </section>
    );
  return (
    <>
      <PageHeader
        title={t("title")}
        description={t("subtitle.platform")}
        crumbs={await pageCrumbs(href)}
      />
      {board}
    </>
  );
}
