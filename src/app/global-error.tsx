"use client";

import "./globals.css";
import { NextIntlClientProvider } from "next-intl";
import { Button, ErrorState } from "@/components/ui";
import en from "../messages/en.json";
import es from "../messages/es.json";

/** Last resort when the root layout itself fails. It carries its own texts because nothing above it works. */
export default function GlobalError({ reset }: { reset: () => void }) {
  const locale =
    typeof navigator !== "undefined" && navigator.language.startsWith("es") ? "es" : "en";
  const messages = locale === "es" ? es : en;
  return (
    <html lang={locale}>
      <body>
        <NextIntlClientProvider locale={locale} messages={messages}>
          <main className="grid min-h-dvh place-items-center p-4">
            <ErrorState
              heading="h1"
              title={messages.errors.loadFailedTitle}
              description={messages.errors.loadFailedBody}
              action={
                <Button variant="primary" onClick={reset}>
                  {messages.common.tryAgain}
                </Button>
              }
            />
          </main>
        </NextIntlClientProvider>
      </body>
    </html>
  );
}
