"use client";

import { useTranslations } from "next-intl";
import { Button, ProviderIcon } from "@/components/ui";
import { OAUTH_PROVIDER_NAME, type OAuthReturnPath } from "@/lib/config/oauth";
import { useProviderLabel } from "@/lib/i18n/use-provider-label";

/**
 * "Continue with Google / GitHub / ...": plain links to the web, which sends the browser to the backend and the
 * provider. The providers are the ones the backend offers, so a new one needs no code. `returnTo` is the page the person
 * is on (a closed list): after the provider, they come back to it. Nothing at all (not even the "or") when there is none.
 */
export function OAuthButtons({
  providers,
  returnTo,
}: {
  providers: readonly string[];
  returnTo?: OAuthReturnPath;
}) {
  const t = useTranslations("auth");
  const label = useProviderLabel();
  const names = providers.filter((name) => OAUTH_PROVIDER_NAME.test(name));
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
          <a
            href={`/oauth/${provider}/start${returnTo === undefined ? "" : `?return=${returnTo}`}`}
          >
            <ProviderIcon name={provider} />
            {t("signIn.withProvider", { provider: label(provider) })}
          </a>
        </Button>
      ))}
    </div>
  );
}
