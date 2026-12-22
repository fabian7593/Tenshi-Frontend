import "server-only";
import { cache } from "react";
import { currentCompanySite, currentSite } from "@/features/site/server";
import { readInvitationToken } from "@/lib/session/write";
import {
  capabilitiesWireSchema,
  featuresAtCompany,
  resolveFeatures,
  resolveBilling,
  resolveLocales,
  resolveOAuthProviders,
  resolveSaas,
  resolveTimeZone,
  type BillingFlags,
  type Capabilities,
  type FeatureFlags,
  type SaasFlags,
} from "@/lib/capabilities";
import { getConfig } from "@/lib/config/server";
import { LOCALES, type Locale } from "@/lib/i18n/locale";
import { envelope, tenshi } from "@/lib/tenshi";
import { frontendConfig } from "../../../../tenshi-web.config";

/**
 * `GET /app/capabilities` (public, Tenshi 2.1): what the backend offers before the sign-in. Once per request. A
 * backend without the route, or one that does not answer, gives `null`: then the configuration decides and the
 * backend still judges every request.
 */
export const loadCapabilities = cache(async (): Promise<Capabilities | null> => {
  const result = await tenshi().request({
    path: "/app/capabilities",
    schema: envelope(capabilitiesWireSchema),
  });
  return result.ok ? result.value.data : null;
});

/** The kind of SaaS the web follows: `saas` of the capabilities, then `SAAS.SHAPE`, then the mode of the tenancy. */
export async function loadSaas(): Promise<SaasFlags> {
  return resolveSaas(frontendConfig.SAAS.SHAPE, await loadCapabilities());
}

/**
 * Whether billing exists in this backend, the one currency of the project and how its free trial asks for the card
 * (`billing` of the capabilities).
 */
export async function loadBilling(): Promise<BillingFlags> {
  return resolveBilling(await loadCapabilities());
}

/** The time zone of every date of this web (see `resolveTimeZone`). A backend that does not answer is not asked again. */
export async function loadTimeZone(): Promise<string | undefined> {
  if ((await currentSite()).kind === "unavailable") return undefined;
  return resolveTimeZone(await loadCapabilities());
}

/** The languages the pickers offer: the ones of `I18N.LOCALES` that the backend also has (`languages`). */
export async function loadLocales(): Promise<readonly Locale[]> {
  return resolveLocales(LOCALES, await loadCapabilities());
}

/**
 * What to show: the backend offers it and `FEATURES` of tenshi-frontend-config.json allows it. At the own domain of a
 * company there are no providers, and an account is created only with an invitation in hand.
 */
export async function loadFeatures(): Promise<FeatureFlags> {
  const features = resolveFeatures(
    frontendConfig.FEATURES,
    await loadCapabilities(),
    getConfig().oauthProviders,
  );
  if ((await currentCompanySite()) === null) return features;
  return featuresAtCompany(features, (await readInvitationToken()) !== null);
}

/**
 * The login providers of the backend (`oauth_providers` of the capabilities), narrowed by the optional list of the
 * environment. The one list for the buttons, the start of a login and the page of connected accounts. Empty at the own
 * domain of a company: a provider sends people back only to the main address, the one registered with it.
 */
export async function loadOAuthProviders(): Promise<string[]> {
  if ((await currentSite()).kind !== "main") return [];
  return resolveOAuthProviders(
    (await loadCapabilities())?.oauth_providers,
    getConfig().oauthProviders,
  );
}
