import "server-only";
import { currentCompanySite } from "@/features/site/server";
import type { SessionContext } from "@/lib/session/context";
import { loadFeatures } from "./dal/features";

/**
 * Whether this person has to be asked about the news: the application asks for them, they never answered, the switch to
 * change it later is shown, and they are not at the own domain of a company (the news are of the application).
 */
export async function gateAsksForNews(
  context: Pick<SessionContext, "newsletter">,
): Promise<boolean> {
  if (context.newsletter === null || context.newsletter.answered) return false;
  const [site, features] = await Promise.all([currentCompanySite(), loadFeatures()]);
  return site === null && features.NEWS_PREFERENCES;
}
