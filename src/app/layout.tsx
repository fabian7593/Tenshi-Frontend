import "./globals.css";
import type { Metadata, Viewport } from "next";
import { Inter, Unbounded } from "next/font/google";
import { cookies, headers } from "next/headers";
import type { ReactNode } from "react";
import { NextIntlClientProvider } from "next-intl";
import { getLocale, getTranslations } from "next-intl/server";
import { Toaster } from "@/components/ui";
import { landingMessages } from "@/features/landing/server";
import { currentSite } from "@/features/site/server";
import { themeCss } from "@/lib/design/theme-css";
import { DRAWN_FOR_HEADER, PAYS_HEADER } from "@/lib/drawn-for";
import { NONCE_HEADER } from "@/lib/security/nonce";
import { THEME_COOKIE } from "@/lib/session/cookies";
import { identityOf, signedTitle } from "@/lib/site";
import { frontendConfig, publicConfig } from "../../tenshi-web.config";

// Self-hosted by next/font at build time: the browser never calls a font server
const inter = Inter({ subsets: ["latin"], variable: "--font-inter", display: "swap" });
const unbounded = Unbounded({
  subsets: ["latin"],
  weight: ["600", "800"],
  variable: "--font-unbounded",
  display: "swap",
});
/** The name and the icons of the tab: the app's, or the ones of the company at its own domain. */
export async function generateMetadata(): Promise<Metadata> {
  const { name, icon, touchIcon } = identityOf(await currentSite(), publicConfig.appName);
  return {
    title:
      name === null ? (await getTranslations("errors"))("siteNotReadyTitle") : signedTitle(name),
    robots: { index: false, follow: false },
    icons: {
      ...(icon === null ? {} : { icon }),
      ...(touchIcon === null ? {} : { apple: touchIcon }),
    },
  };
}

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  colorScheme: "dark light",
};

const THEMES = new Set(["light", "dark"]);
// Computed once: the configuration does not change while the server runs
const templateCss = themeCss(frontendConfig.BRAND);

/** Root of every page: language, theme and template of the visitor, fonts, and the toast queue. */
export default async function RootLayout({ children }: Readonly<{ children: ReactNode }>) {
  const [locale, cookieStore, requestHeaders, ofLanding] = await Promise.all([
    getLocale(),
    cookies(),
    headers(),
    landingMessages(),
  ]);
  const { THEME } = frontendConfig;
  const saved = cookieStore.get(THEME_COOKIE)?.value;
  // The saved choice counts only when people may change the theme; otherwise THEME.MODE is for everybody
  const chosen =
    THEME.USER_CAN_CHANGE && saved !== undefined && THEMES.has(saved) ? saved : undefined;
  // No attribute means "system": the operating system decides
  const theme = chosen ?? (THEME.MODE === "system" ? undefined : THEME.MODE);
  const nonce = requestHeaders.get(NONCE_HEADER) ?? undefined;
  return (
    <html
      lang={locale}
      data-theme={theme}
      data-template={frontendConfig.BRAND.TEMPLATE}
      data-density={frontendConfig.BRAND.DENSITY ?? "comfortable"}
      // Whom this document is drawn for: the browser sends it back with every request (`lib/drawn-for`)
      data-drawn-for={requestHeaders.get(DRAWN_FOR_HEADER) ?? undefined}
      data-pays={requestHeaders.get(PAYS_HEADER) ?? undefined}
      className={`${inter.variable} ${unbounded.variable}`}
      suppressHydrationWarning
    >
      <head>
        {templateCss === "" ? null : (
          <style
            nonce={nonce}
            suppressHydrationWarning
            dangerouslySetInnerHTML={{ __html: templateCss }}
          />
        )}
      </head>
      <body>
        {/* Every page gets the texts of the whole app; the landing, only its own */}
        <NextIntlClientProvider {...(ofLanding === null ? {} : { messages: ofLanding })}>
          {children}
          <Toaster />
        </NextIntlClientProvider>
      </body>
    </html>
  );
}
