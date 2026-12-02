import { render, type RenderOptions } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { NextIntlClientProvider } from "next-intl";
import type { ReactElement, ReactNode } from "react";
import { mergeMessages, type Messages } from "../src/lib/i18n/messages";
import en from "../src/messages/en.json";
import es from "../src/messages/es.json";

// The texts of every feature (`src/features/<module>/messages/<locale>.json`), like the application loads them
const featureEn = import.meta.glob<Messages>("../src/features/*/messages/en.json", {
  eager: true,
  import: "default",
});
const featureEs = import.meta.glob<Messages>("../src/features/*/messages/es.json", {
  eager: true,
  import: "default",
});
const all = {
  en: mergeMessages([en, ...Object.values(featureEn)]),
  es: mergeMessages([es, ...Object.values(featureEs)]),
};

/** Renders with the messages of a language, like the root layout does. */
export function renderIntl(
  ui: ReactElement,
  { locale = "en", ...options }: RenderOptions & { locale?: "en" | "es" } = {},
) {
  const messages = all[locale];
  const wrapper = ({ children }: { children: ReactNode }) => (
    <NextIntlClientProvider locale={locale} messages={messages} timeZone="UTC">
      {children}
    </NextIntlClientProvider>
  );
  return { user: userEvent.setup(), ...render(ui, { wrapper, ...options }) };
}
