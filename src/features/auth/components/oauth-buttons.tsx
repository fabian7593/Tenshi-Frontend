import { useTranslations } from "next-intl";
import { Button } from "@/components/ui";

/** "Continue with Google / GitHub": plain links to the web, which sends the browser to the backend and the provider. */
export function OAuthButtons({ providers }: { providers: readonly string[] }) {
  const t = useTranslations("auth");
  if (providers.length === 0) return null;
  return (
    <div className="flex flex-col gap-3">
      <div className="flex items-center gap-3 text-[13px] text-muted">
        <span aria-hidden="true" className="h-px flex-1 bg-border" />
        {t("signIn.or")}
        <span aria-hidden="true" className="h-px flex-1 bg-border" />
      </div>
      {providers.map((provider) => (
        <Button key={provider} asChild variant="secondary" size="lg" className="w-full">
          {/* A plain link on purpose: the next step leaves the site (a form would be stopped by the CSP) */}
          <a href={`/oauth/${provider}/start`}>
            {t("signIn.withProvider", { provider: t(`providers.${provider}`) })}
          </a>
        </Button>
      ))}
    </div>
  );
}
