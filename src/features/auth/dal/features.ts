import "server-only";
import { cache } from "react";
import {
  capabilitiesWireSchema,
  resolveFeatures,
  type Capabilities,
  type FeatureFlags,
} from "@/lib/capabilities";
import { getConfig } from "@/lib/config/server";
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

/** What to show: the backend offers it and `FEATURES` of tenshi-frontend-config.json allows it. */
export async function loadFeatures(): Promise<FeatureFlags> {
  return resolveFeatures(
    frontendConfig.FEATURES,
    await loadCapabilities(),
    getConfig().oauthProviders,
  );
}
