import "server-only";
import { cache } from "react";
import {
  capabilitiesWireSchema,
  resolveFeatures,
  resolveBilling,
  resolveLocales,
  resolveOAuthProviders,
  resolveSaas,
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

/** Whether billing exists in this backend and how its free trial asks for the card (`billing` of the capabilities). */
export async function loadBilling(): Promise<BillingFlags> {
  return resolveBilling(await loadCapabilities());
}

/** The languages the pickers offer: the ones of `I18N.LOCALES` that the backend also has (`languages`). */
export async function loadLocales(): Promise<readonly Locale[]> {
  return resolveLocales(LOCALES, await loadCapabilities());
}

/** What to show: the backend offers it and `FEATURES` of tenshi-frontend-config.json allows it. */
export async function loadFeatures(): Promise<FeatureFlags> {
  return resolveFeatures(
    frontendConfig.FEATURES,
    await loadCapabilities(),
    getConfig().oauthProviders,
  );
}

/**
 * The login providers of the backend (`oauth_providers` of the capabilities), narrowed by the optional list of the
 * environment. The one list for the buttons, the start of a login and the page of connected accounts.
 */
export async function loadOAuthProviders(): Promise<string[]> {
  return resolveOAuthProviders(
    (await loadCapabilities())?.oauth_providers,
    getConfig().oauthProviders,
  );
}
