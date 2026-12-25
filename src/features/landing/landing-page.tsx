import "./landing.css";
import { getLocale, getTranslations } from "next-intl/server";
import { loadBilling, loadCapabilities, loadFeatures } from "@/features/auth/server";
import { loadPricing } from "@/features/billing/server";
import { sectionsOf } from "@/lib/frontend-config/landing";
import { frontendConfig, publicConfig } from "../../../tenshi-web.config";
import { LandingFooter } from "./components/footer";
import { LandingHeader } from "./components/header";
import { Hero } from "./heroes/hero";
import { planLanding, takesLeads } from "./plan";
import { Section } from "./sections/section";
import type { SectionContext } from "./sections/context";
import { loadLandingWords } from "./words";

/**
 * The public page of the SaaS (specs/150-landing.md): the opening and the sections of the configuration, with the words
 * of the project. Everything is drawn on the server; only the menus, the form and the prices have code in the browser.
 */
export async function LandingPage() {
  const { LANDING } = frontendConfig;
  const locale = await getLocale();
  const [words, t, capabilities, features, billing, pricing] = await Promise.all([
    loadLandingWords(locale),
    getTranslations("landing"),
    loadCapabilities(),
    loadFeatures(),
    loadBilling(),
    sectionsOf(LANDING).includes("plans") ? loadPricing() : "off",
  ]);
  const plans = typeof pricing === "object" && pricing.plans.length > 0 ? pricing : null;
  const { texts } = words;
  const plan = planLanding(LANDING, texts, {
    leads: takesLeads(capabilities),
    registration: features.REGISTRATION,
    plans: plans !== null,
  });
  // The words of the project for the button fit only the action they were written for
  const own = plan.isUsualAction ? texts.action : undefined;
  const actionLabel = own ?? t(`action.${plan.action}`);
  const context: SectionContext = { plan, texts, actionLabel, locale, name: publicConfig.appName };
  const poster = plan.hero === "poster";
  return (
    <div className="lp" data-look={plan.look}>
      <a href="#main" className="lp-skip">
        {t("skip")}
      </a>
      <LandingHeader context={context} onAccent={poster} />
      {/* The words may be in another language than the rest of the page: a screen reader has to know */}
      <main id="main" lang={words.language === locale ? undefined : words.language}>
        <Hero context={context} />
        {plan.sections.map((name) => (
          <Section key={name} name={name} context={context} plans={plans} />
        ))}
      </main>
      <LandingFooter
        languages={words.languages}
        locale={locale}
        // Nothing is for sale yet: the page of a waiting list says one thing
        showsPlansLink={billing.available && LANDING.TYPE !== "waitlist"}
        onAccent={poster && plan.sections.length === 0}
      />
    </div>
  );
}
