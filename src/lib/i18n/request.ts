import "server-only";
import { cookies, headers } from "next/headers";
import { getRequestConfig } from "next-intl/server";
import { getConfig } from "@/lib/config/server";
import { LOCALE_COOKIE } from "@/lib/session/cookies";
import { openSession } from "@/lib/session/payload";
import { cookieName, SESSION_COOKIE } from "@/lib/session/cookies";
import { chooseLocale } from "./locale";
import { featureMessageLoaders } from "../../messages/features";
import { loadMessages } from "./messages";

/** Locale of the request (no locale in the URL): preference of the user, cookie, Accept-Language, the default. */
export default getRequestConfig(async () => {
  const [cookieStore, headerStore] = await Promise.all([cookies(), headers()]);
  const config = getConfig();
  const sealed = cookieStore.get(cookieName(SESSION_COOKIE, config.secureOrigin))?.value;
  const opened = sealed === undefined ? null : openSession(sealed, config.sessionKeys, Date.now());
  const locale = chooseLocale({
    preference: opened?.ok === true ? opened.value.data.locale : null,
    cookie: cookieStore.get(LOCALE_COOKIE)?.value,
    acceptLanguage: headerStore.get("accept-language"),
  });
  return { locale, messages: await loadMessages(locale, featureMessageLoaders[locale]) };
});
