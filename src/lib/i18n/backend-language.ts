import "server-only";
import { getLocale } from "next-intl/server";

/**
 * The language of the page, for the few calls whose answer the backend writes for people: the email of an invitation (the
 * invited person may have no account, so no language) and the descriptions of the permissions. Without it the backend
 * would use its default language. Everything else the web says comes from its own messages.
 */
export async function languageHeader(): Promise<{ "accept-language": string }> {
  return { "accept-language": await getLocale() };
}
