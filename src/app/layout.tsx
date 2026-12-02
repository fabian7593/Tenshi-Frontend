import "./globals.css";
import type { Metadata, Viewport } from "next";
import { Inter, Unbounded } from "next/font/google";
import { cookies } from "next/headers";
import type { ReactNode } from "react";
import { NextIntlClientProvider } from "next-intl";
import { getLocale } from "next-intl/server";
import { Toaster } from "@/components/ui";
import { THEME_COOKIE } from "@/lib/session/cookies";
import { publicConfig } from "../../tenshi-web.config";

// Self-hosted by next/font at build time: the browser never calls a font server
const inter = Inter({ subsets: ["latin"], variable: "--font-inter", display: "swap" });
const unbounded = Unbounded({
  subsets: ["latin"],
  weight: ["600", "800"],
  variable: "--font-unbounded",
  display: "swap",
});
export const metadata: Metadata = {
  title: { default: publicConfig.appName, template: `%s · ${publicConfig.appName}` },
  robots: { index: false, follow: false },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  colorScheme: "dark light",
};

const THEMES = new Set(["light", "dark"]);

/** Root of every page: language and theme of the visitor, fonts, and the toast queue. */
export default async function RootLayout({ children }: Readonly<{ children: ReactNode }>) {
  const [locale, cookieStore] = await Promise.all([getLocale(), cookies()]);
  const saved = cookieStore.get(THEME_COOKIE)?.value;
  // No attribute means "system": the operating system decides
  const theme = saved !== undefined && THEMES.has(saved) ? saved : undefined;
  return (
    <html
      lang={locale}
      data-theme={theme}
      className={`${inter.variable} ${unbounded.variable}`}
      suppressHydrationWarning
    >
      <body>
        <NextIntlClientProvider>
          {children}
          <Toaster />
        </NextIntlClientProvider>
      </body>
    </html>
  );
}
