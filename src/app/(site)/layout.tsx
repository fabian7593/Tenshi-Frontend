import type { ReactNode } from "react";
import { cookies } from "next/headers";
import { getLocale } from "next-intl/server";
import { setPreferenceAction } from "@/features/auth";
import { Logo, PublicControls } from "@/components/shell";
import { LOCALES } from "@/lib/i18n/locale";
import { THEME_COOKIE } from "@/lib/session/cookies";
import { publicConfig } from "../../../tenshi-web.config";

/** Public pages that need the whole width (the price page): the logo and the language and theme controls on top. */
export default async function SiteLayout({ children }: Readonly<{ children: ReactNode }>) {
  const [locale, cookieStore] = await Promise.all([getLocale(), cookies()]);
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
            locales={LOCALES}
            setPreference={setPreferenceAction}
          />
        </header>
        <main id="main">{children}</main>
      </div>
    </div>
  );
}
