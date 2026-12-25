import "server-only";
import { cookies, headers } from "next/headers";
import { getRequestConfig } from "next-intl/server";
import { loadTimeZone } from "@/features/auth/server";
import { getConfig } from "@/lib/config/server";
import { ADDRESS_LANGUAGE_HEADER } from "@/lib/i18n/address";
import { chooseLocale } from "@/lib/i18n/locale";
import { loadMessages } from "@/lib/i18n/messages";
import { LOCALE_COOKIE } from "@/lib/session/cookies";
import { openSession } from "@/lib/session/payload";
import { cookieName, SESSION_COOKIE } from "@/lib/session/cookies";
import { featureMessageLoaders } from "./features";

/**
 * The language, the texts and the time zone of one request. The language has no place in the address (but the one of the
 * landing): preference of the person, cookie, `Accept-Language`, the default. It lives here, outside `lib/`, because it joins the texts and the
 * capabilities that belong to features.
 */
export default getRequestConfig(async () => {
  const [cookieStore, headerStore] = await Promise.all([cookies(), headers()]);
  const config = getConfig();
  const sealed = cookieStore.get(cookieName(SESSION_COOKIE, config.secureOrigin))?.value;
  const opened = sealed === undefined ? null : openSession(sealed, config.sessionKeys, Date.now());
  const locale = chooseLocale({
    preference: opened?.ok === true ? opened.value.data.locale : null,
    address: headerStore.get(ADDRESS_LANGUAGE_HEADER),
    cookie: cookieStore.get(LOCALE_COOKIE)?.value,
    acceptLanguage: headerStore.get("accept-language"),
  });
  const [messages, timeZone] = await Promise.all([
    loadMessages(locale, featureMessageLoaders[locale]),
    loadTimeZone(),
  ]);
  return { locale, messages, ...(timeZone === undefined ? {} : { timeZone }) };
});
