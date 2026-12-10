import { render, type RenderOptions } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { NextIntlClientProvider } from "next-intl";
import type { ReactElement, ReactNode } from "react";
import { LANGUAGES, type Language } from "../src/lib/i18n/languages";
import { mergeMessages, type Messages } from "../src/lib/i18n/messages";

// The texts of every language, the shared ones and the ones of each feature, like the application loads them
const files = import.meta.glob<Messages>(
  ["../src/messages/*.json", "../src/features/*/messages/*.json"],
  { eager: true, import: "default" },
);

/** Every text of a language: `src/messages/<locale>.json` and `src/features/<module>/messages/<locale>.json`. */
export function messagesOf(language: Language): Messages {
  return mergeMessages(
    Object.entries(files)
      .filter(([path]) => path.endsWith(`/${language}.json`))
      .map(([, messages]) => messages),
  );
}
const all = Object.fromEntries(
  LANGUAGES.map((language) => [language, messagesOf(language)]),
) as Record<Language, Messages>;

/** Renders with the messages of a language, like the root layout does. */
export function renderIntl(
  ui: ReactElement,
  { locale = "en", ...options }: RenderOptions & { locale?: Language } = {},
) {
  const messages = all[locale];
  const wrapper = ({ children }: { children: ReactNode }) => (
    <NextIntlClientProvider locale={locale} messages={messages} timeZone="UTC">
      {children}
    </NextIntlClientProvider>
  );
  return { user: userEvent.setup(), ...render(ui, { wrapper, ...options }) };
}
