import "server-only";
import { getLocale } from "next-intl/server";

/**
 * The language of the page, for the calls whose answer brings text for people: the names of plans, packs of credits,
 * priced actions and roles, the texts of the permissions, and the email of an invitation (the invited person may have no
 * account, so no language). Without it the backend would answer in its default language. Everything else the web says
 * comes from its own messages. An answer kept in a cache keeps one copy per language.
 */
export async function languageHeader(): Promise<{ "accept-language": string }> {
  return { "accept-language": await getLocale() };
}
