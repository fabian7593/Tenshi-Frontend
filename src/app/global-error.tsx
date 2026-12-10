"use client";

import "./globals.css";
import { Button, ErrorState } from "@/components/ui";
import { DEFAULT_LOCALE, resolveLocale, type Locale } from "@/lib/i18n/locale";
import texts from "./global-error-texts.json";

/** The language of the page that failed, then the one of the browser. */
function currentLocale(): Locale {
  if (typeof document === "undefined") return DEFAULT_LOCALE;
  return (
    resolveLocale(document.documentElement.lang) ??
    resolveLocale(navigator.language) ??
    DEFAULT_LOCALE
  );
}

/**
 * Last resort when the root layout itself fails. Nothing above it works, so it carries its own texts: three sentences
 * per language, the same as in `src/messages` (a test compares them).
 */
export default function GlobalError({ reset }: { reset: () => void }) {
  const locale = currentLocale();
  const { title, body, tryAgain } = texts[locale];
  return (
    <html lang={locale}>
      <body>
        <main className="grid min-h-dvh place-items-center p-4">
          <ErrorState
            heading="h1"
            title={title}
            description={body}
            action={
              <Button variant="primary" onClick={reset}>
                {tryAgain}
              </Button>
            }
          />
        </main>
      </body>
    </html>
  );
}
