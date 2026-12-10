import "server-only";
import { currentCompanySite } from "@/features/site/server";
import { getConfig } from "@/lib/config/server";
import { frontendConfig } from "../../../tenshi-web.config";
import { legalLinks, type LegalKind, type LegalLink } from "./links";

/** The links to the legal pages for the page being drawn: at the own domain of a company they go to the main address. */
export async function legalLinksHere(): Promise<Record<LegalKind, LegalLink>> {
  const site = await currentCompanySite();
  return legalLinks(frontendConfig.LEGAL, site === null ? null : getConfig().origin);
}
