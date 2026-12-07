"use client";

import { useTranslations } from "next-intl";
import { Button, ProviderIcon } from "@/components/ui";
import { OAUTH_PROVIDER_NAME, type OAuthReturnPath } from "@/lib/config/oauth";
import { useProviderLabel } from "@/lib/i18n/use-provider-label";
import { intentQuery, type PlanIntent } from "@/lib/session/plan-intent";

/**
 * "Continue with Google / GitHub / ...": plain links to the web, which sends the browser to the backend and the
 * provider. The providers are the ones the backend offers, so a new one needs no code. `returnTo` is the page the person
 * is on (a closed list): after the provider, they come back to it. `plan` is the plan chosen on the price page: it
 * travels in the link so a social sign-up keeps it like the form does. Nothing at all (not even the "or") when there
 * is no provider.
 */
export function OAuthButtons({
  providers,
  returnTo,
  plan = null,
}: {
  providers: readonly string[];
  returnTo?: OAuthReturnPath;
  plan?: PlanIntent | null;
}) {
  const t = useTranslations("auth");
  const label = useProviderLabel();
  const names = providers.filter((name) => OAUTH_PROVIDER_NAME.test(name));
  const query = new URLSearchParams(intentQuery(plan));
  if (returnTo !== undefined) query.set("return", returnTo);
  const suffix = query.size === 0 ? "" : `?${query.toString()}`;
  if (names.length === 0) return null;
  return (
    <div className="flex flex-col gap-3">
      <div className="flex items-center gap-3 text-[13px] text-muted">
        <span aria-hidden="true" className="h-px flex-1 bg-border" />
        {t("signIn.or")}
        <span aria-hidden="true" className="h-px flex-1 bg-border" />
      </div>
      {names.map((provider) => (
        <Button key={provider} asChild variant="secondary" size="lg" className="w-full">
          {/* A plain link on purpose: the next step leaves the site (a form would be stopped by the CSP) */}
          <a href={`/oauth/${provider}/start${suffix}`}>
            <ProviderIcon name={provider} />
            {t("signIn.withProvider", { provider: label(provider) })}
          </a>
        </Button>
      ))}
    </div>
  );
}
