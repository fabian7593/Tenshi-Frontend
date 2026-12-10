import type { ReactNode } from "react";
import { cookies } from "next/headers";
import { getLocale } from "next-intl/server";
import { setPreferenceAction } from "@/features/auth";
import { loadLocales } from "@/features/auth/server";
import { onlyAtMain } from "@/features/site/server";
import { Logo, PublicControls } from "@/components/shell";
import { THEME_COOKIE } from "@/lib/session/cookies";
import { publicConfig } from "../../../tenshi-web.config";

/** Public pages that need the whole width (the price page): the logo and the language and theme controls on top. */
export default async function SiteLayout({ children }: Readonly<{ children: ReactNode }>) {
  // The public site of the SaaS is only at the main address (the proxy already answers 404 anywhere else)
  await onlyAtMain();
  const [locale, locales, cookieStore] = await Promise.all([getLocale(), loadLocales(), cookies()]);
  const saved = cookieStore.get(THEME_COOKIE)?.value;
  const theme = saved === "light" || saved === "dark" ? saved : "system";
  return (
    <div className="min-h-dvh bg-bg text-text">
      <div className="mx-auto flex w-full max-w-6xl flex-col gap-10 px-4 py-6 md:px-8 md:py-8">
        <header className="flex flex-wrap items-center justify-between gap-3">
          <Logo brand={publicConfig.brandName} size={34} />
          <PublicControls
            theme={theme}
            locale={locale}
            locales={locales}
            setPreference={setPreferenceAction}
          />
        </header>
        <main id="main">{children}</main>
      </div>
    </div>
  );
}
