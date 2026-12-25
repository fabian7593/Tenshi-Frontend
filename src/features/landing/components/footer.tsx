import { getTranslations } from "next-intl/server";
import { cn, WholePageLink } from "@/components/ui";
import { legalLinks } from "@/features/legal/server";
import { taglineOf } from "@/lib/frontend-config/tagline";
import { languageAddress } from "@/lib/i18n/address";
import { languageName } from "@/lib/i18n/languages";
import type { Locale } from "@/lib/i18n/locale";
import { frontendConfig, publicConfig } from "../../../../tenshi-web.config";

/** The end of the page: the sentence of the brand, the pages that exist and the other languages. */
export async function LandingFooter({
  languages,
  locale,
  showsPlansLink,
  onAccent,
}: {
  languages: readonly Locale[];
  locale: string;
  showsPlansLink: boolean;
  onAccent: boolean;
}) {
  const t = await getTranslations("landing");
  const legal = legalLinks(frontendConfig.LEGAL);
  const tagline = taglineOf(frontendConfig, locale);
  const away = (external: boolean) => (external ? { target: "_blank", rel: "noreferrer" } : {});
  return (
    <footer className={cn("lp-footer", onAccent && "lp-on-accent")}>
      <div className="lp-wrap lp-footer-row">
        <p className="lp-footer-name">
          <strong>{publicConfig.appName}</strong>
          {tagline === null ? null : <span>{tagline}</span>}
        </p>
        <ul className="lp-footer-links">
          {showsPlansLink ? (
            <li>
              <WholePageLink href="/pricing">{t("footer.prices")}</WholePageLink>
            </li>
          ) : null}
          <li>
            <WholePageLink href={legal.terms.href} {...away(legal.terms.external)}>
              {t("footer.terms")}
            </WholePageLink>
          </li>
          <li>
            <WholePageLink href={legal.privacy.href} {...away(legal.privacy.external)}>
              {t("footer.privacy")}
            </WholePageLink>
          </li>
        </ul>
        {languages.length < 2 ? null : (
          <nav aria-label={t("footer.languages")}>
            <ul className="lp-footer-links">
              {languages.map((language) => (
                <li key={language}>
                  <a
                    href={languageAddress(language)}
                    lang={language}
                    hrefLang={language}
                    {...(language === locale ? { "aria-current": "true" as const } : {})}
                  >
                    {languageName(language)}
                  </a>
                </li>
              ))}
            </ul>
          </nav>
        )}
      </div>
    </footer>
  );
}
