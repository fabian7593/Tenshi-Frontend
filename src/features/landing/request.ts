import "server-only";
import { headers } from "next/headers";
import { cache } from "react";
import { currentSite } from "@/features/site/server";
import { ADDRESS_LANGUAGE_HEADER } from "@/lib/i18n/address";
import { RETURN_TO_HEADER } from "@/lib/security/nonce";
import { readSession } from "@/lib/session/server";
import { frontendConfig } from "../../../tenshi-web.config";

/** Whether `/` shows the landing to this visitor: it is on, at the main address, and there is no session. */
export const showsLanding = cache(async (): Promise<boolean> => {
  if (!frontendConfig.LANDING.ENABLED) return false;
  const [site, session] = await Promise.all([currentSite(), readSession()]);
  return site.kind === "main" && session === null;
});

/** Whether the document of this request is the landing. Read by the root layout, which does not know its page. */
export const isLandingDocument = cache(async (): Promise<boolean> => {
  if (!frontendConfig.LANDING.ENABLED) return false;
  const requestHeaders = await headers();
  const path = requestHeaders.get(RETURN_TO_HEADER)?.split("?")[0];
  if (path !== "/" && requestHeaders.get(ADDRESS_LANGUAGE_HEADER) === null) return false;
  return showsLanding();
});
