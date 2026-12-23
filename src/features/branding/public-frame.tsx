import { cookies, headers } from "next/headers";
import { getLocale, getTranslations } from "next-intl/server";
import type { ReactNode } from "react";
import { BrandStyle, DiamondMark, Logo, PublicControls } from "@/components/shell";
import { setPreferenceAction } from "@/features/auth";
import { loadLocales } from "@/features/auth/server";
import { brandCss } from "@/lib/design/brand";
import { taglineOf } from "@/lib/frontend-config/tagline";
import { NONCE_HEADER } from "@/lib/security/nonce";
import { THEME_COOKIE } from "@/lib/session/cookies";
import { frontendConfig, publicConfig } from "../../../tenshi-web.config";
import type { PublicBrand } from "./dal/public";

/**
 * The frame of the auth pages: the brand panel at the left and the form at the right (it stacks on narrow screens).
 * With a `brand` (the sign-in page of a company with white label) the panel shows its logo, name and color instead of
 * the app's, and the app only appears as "powered by" unless the company hides it. Without one it is the app's frame:
 * its logo, its name and its own sentence (`BRAND.TAGLINE`). Only Tenshi itself speaks about the framework.
 */
export async function PublicFrame({
  brand,
  children,
}: {
  brand: PublicBrand | null;
  children: ReactNode;
}) {
  const [t, shell, locale, locales, cookieStore, requestHeaders] = await Promise.all([
    getTranslations("auth.brand"),
    getTranslations("shell"),
    getLocale(),
    loadLocales(),
    cookies(),
    headers(),
  ]);
  const saved = cookieStore.get(THEME_COOKIE)?.value;
  const theme = saved === "light" || saved === "dark" ? saved : "system";
  const name = brand?.displayName ?? publicConfig.brandName;
  const tenshi = brand === null && publicConfig.isTenshi;
  const logo = brand?.logoSrc ?? publicConfig.logo;
  const tagline =
    brand === null ? (taglineOf(frontendConfig, locale) ?? (tenshi ? t("tagline") : null)) : null;
  return (
    <div className="flex min-h-dvh flex-wrap bg-bg text-text">
      <BrandStyle
        css={brandCss(brand?.accent ?? null)}
        nonce={requestHeaders.get(NONCE_HEADER) ?? undefined}
      />
      <aside
        aria-label={name}
        data-testid={brand === null ? undefined : "branded-panel"}
        className="hidden flex-[1_1_520px] flex-col justify-between gap-10 border-e border-brand-border bg-brand-bg p-14 text-brand-text md:flex"
      >
        <span className="text-[13px] uppercase tracking-[0.12em] text-brand-faint">
          {tenshi ? t("eyebrow") : ""}
        </span>
        <div className="flex flex-col items-center gap-7 text-center">
          {logo === null ? (
            <DiamondMark size={176} glow="strong" tone="brand" />
          ) : (
            // The logo is served by this web, so the page keeps `img-src 'self'`
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={logo}
              alt=""
              width={176}
              height={176}
              className="size-44 object-contain"
              data-testid="branded-logo"
            />
          )}
          <div className="flex flex-col gap-1.5">
            <span
              data-wordmark
              className="font-display text-[44px] font-extrabold tracking-[0.1em] [text-shadow:0_0_18px_rgb(255_255_255/0.35)]"
            >
              {name}
            </span>
            {tenshi ? (
              <span lang="ja" className="text-xl text-brand-muted">
                天使
              </span>
            ) : null}
          </div>
          {tagline === null ? null : (
            <p className="max-w-sm text-base leading-relaxed text-brand-muted">{tagline}</p>
          )}
        </div>
        <span className="text-[13px] text-brand-faint">
          {brand === null
            ? tenshi
              ? t("openSource")
              : ""
            : brand.hidePoweredBy
              ? ""
              : shell("poweredBy", { brand: publicConfig.brandName })}
        </span>
      </aside>
      <main className="flex flex-[1_1_420px] flex-col gap-6 p-6 md:p-8">
        <div className="flex flex-wrap items-center justify-end gap-3">
          {/* On phones the brand panel is hidden: the logo stays at the top of the form */}
          <Logo
            brand={name}
            image={brand?.logoSrc ?? null}
            size={34}
            className="me-auto md:hidden"
          />
          <PublicControls
            theme={theme}
            locale={locale}
            locales={locales}
            setPreference={setPreferenceAction}
          />
        </div>
        <div className="my-auto w-full">{children}</div>
      </main>
    </div>
  );
}
