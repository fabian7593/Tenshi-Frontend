import type { ReactNode } from "react";
import { getTranslations } from "next-intl/server";
import { setPreferenceAction } from "@/features/auth";
import { DiamondMark, Logo, PublicControls } from "@/components/shell";
import { LOCALES } from "@/lib/i18n/locale";
import { cookies } from "next/headers";
import { getLocale } from "next-intl/server";
import { THEME_COOKIE } from "@/lib/session/cookies";
import { publicConfig } from "../../../tenshi-web.config";

/** Auth pages: the brand panel at the left and the form card at the right (it stacks on narrow screens). */
export default async function PublicLayout({ children }: Readonly<{ children: ReactNode }>) {
  const [t, locale, cookieStore] = await Promise.all([
    getTranslations("auth.brand"),
    getLocale(),
    cookies(),
  ]);
  const saved = cookieStore.get(THEME_COOKIE)?.value;
  const theme = saved === "light" || saved === "dark" ? saved : "system";
  return (
    <div className="flex min-h-dvh flex-wrap bg-bg text-text">
      <aside
        aria-label={publicConfig.brandName}
        className="hidden flex-[1_1_520px] flex-col justify-between gap-10 border-e border-brand-border bg-brand-bg p-14 text-brand-text md:flex"
      >
        <span className="text-[13px] uppercase tracking-[0.12em] text-brand-faint">
          {t("eyebrow")}
        </span>
        <div className="flex flex-col items-center gap-7 text-center">
          <DiamondMark size={176} glow="strong" tone="brand" />
          <div className="flex flex-col gap-1.5">
            <span className="font-display text-[44px] font-extrabold tracking-[0.1em] [text-shadow:0_0_18px_rgb(255_255_255/0.35)]">
              {publicConfig.brandName}
            </span>
            <span lang="ja" className="text-xl text-brand-muted">
              天使
            </span>
          </div>
          <p className="max-w-sm text-base leading-relaxed text-brand-muted">{t("tagline")}</p>
        </div>
        <span className="text-[13px] text-brand-faint">{t("openSource")}</span>
      </aside>
      <main className="flex flex-[1_1_420px] flex-col gap-6 p-6 md:p-8">
        <div className="flex flex-wrap items-center justify-end gap-3">
          {/* On phones the brand panel is hidden: the logo stays at the top of the form */}
          <Logo brand={publicConfig.brandName} size={34} className="me-auto md:hidden" />
          <PublicControls
            theme={theme}
            locale={locale}
            locales={LOCALES}
            setPreference={setPreferenceAction}
          />
        </div>
        <div className="my-auto w-full">{children}</div>
      </main>
    </div>
  );
}
