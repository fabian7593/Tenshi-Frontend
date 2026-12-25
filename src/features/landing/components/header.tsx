import { cookies } from "next/headers";
import { getTranslations } from "next-intl/server";
import { cn, WholePageLink } from "@/components/ui";
import { Logo } from "@/components/shell/logo";
import { PublicControls } from "@/components/shell/public-controls";
import { setPreferenceAction } from "@/features/auth/server";
import { languageAddress } from "@/lib/i18n/address";
import { LOCALES } from "@/lib/i18n/locale";
import { THEME_COOKIE } from "@/lib/session/cookies";
import { publicConfig } from "../../../../tenshi-web.config";
import { menuOf } from "../plan";
import type { SectionContext } from "../sections/context";
import { MainButton } from "./main-button";
import { MobileMenu } from "./mobile-menu";

/** The top of the page: who it is, where to go in it, language, light or dark, "Sign in" and the main button. */
export async function LandingHeader({
  context,
  onAccent,
}: {
  context: SectionContext;
  onAccent: boolean;
}) {
  const { plan, locale } = context;
  const [t, cookieStore] = await Promise.all([getTranslations("landing"), cookies()]);
  const saved = cookieStore.get(THEME_COOKIE)?.value;
  const theme = saved === "light" || saved === "dark" ? saved : "system";
  const controls = (
    <PublicControls
      theme={theme}
      locale={locale}
      locales={LOCALES}
      setPreference={setPreferenceAction}
      languageLinks={Object.fromEntries(LOCALES.map((one) => [one, languageAddress(one)]))}
    />
  );
  const links = menuOf(plan.sections).map((name) => (
    <a key={name} href={`#${name}`}>
      {t(`nav.${name}`)}
    </a>
  ));
  const signIn = plan.offersSignIn ? (
    <WholePageLink href="/sign-in">{t("action.signIn")}</WholePageLink>
  ) : null;
  // The form is already on the first screen: a button that leads to it would do nothing
  const button = plan.formInHero ? null : (
    <MainButton context={context} size="md" inverse={onAccent} />
  );
  return (
    <header className={cn("lp-header", onAccent && "lp-on-accent")}>
      <div className="lp-wrap lp-header-row">
        <Logo brand={publicConfig.brandName} size={30} />
        <nav className="lp-nav" aria-label={t("menu")}>
          {links}
        </nav>
        <div className="lp-header-end">
          {controls}
          {signIn === null ? null : <span className="lp-sign-in">{signIn}</span>}
          {button}
        </div>
        <MobileMenu label={t("menu")}>
          {button}
          <nav aria-label={t("menu")} className="lp-menu-links">
            {links}
            {signIn}
          </nav>
          {controls}
        </MobileMenu>
      </div>
    </header>
  );
}
