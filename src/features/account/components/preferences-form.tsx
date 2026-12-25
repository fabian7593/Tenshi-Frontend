"use client";

import { useTranslations } from "next-intl";
import { useHelp } from "@/lib/i18n/use-help";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { Field, Select, toast } from "@/components/ui";
import { languageName } from "@/lib/i18n/languages";
import { SectionCard } from "./section-card";

type Theme = "light" | "dark" | "system";
type Save = (input: { language?: string; theme?: Theme }) => Promise<{ ok: boolean }>;

/**
 * Language and theme. They change the page at once and are saved for the next sign-in. The language is of each person, on
 * every device; a project with one language shows only the theme.
 */
export function PreferencesForm({
  locale,
  locales,
  theme: initialTheme,
  everywhere = true,
  setPreference,
}: {
  locale: string;
  locales: readonly string[];
  theme: Theme;
  /** Whether the backend keeps the theme too: without the module `preferences` it is only of this browser. */
  everywhere?: boolean;
  setPreference: Save;
}) {
  const t = useTranslations("account.preferences");
  const help = useHelp("account.help");
  const shell = useTranslations("shell");
  const router = useRouter();
  const [theme, setTheme] = useState<Theme>(initialTheme);
  const [language, setLanguage] = useState(locale);
  const [, startTransition] = useTransition();

  const save = (change: { language?: string; theme?: Theme }) => {
    startTransition(async () => {
      const result = await setPreference(change);
      if (!result.ok) toast({ title: shell("preferenceNotSaved"), tone: "danger" });
      // A new language needs no message: the whole page says it, and the message would come in the old one
      else if (change.language === undefined) toast({ title: t("saved"), tone: "success" });
      if (change.language !== undefined) router.refresh();
    });
  };
  return (
    <SectionCard title={t("title")} description={t(everywhere ? "description" : "descriptionHere")}>
      <div className="grid max-w-xl gap-5 md:grid-cols-2">
        {locales.length < 2 ? null : (
          <Field label={t("language")} {...help("language", t("language"))}>
            {(control) => (
              <Select
                id={control.id}
                label={t("language")}
                value={language}
                options={locales.map((value) => ({
                  value,
                  label: languageName(value),
                  lang: value,
                }))}
                onValueChange={(value) => {
                  setLanguage(value);
                  save({ language: value });
                }}
              />
            )}
          </Field>
        )}
        <Field label={t("theme")} {...help("theme", t("theme"))}>
          {(control) => (
            <Select
              id={control.id}
              label={t("theme")}
              value={theme}
              options={(["system", "light", "dark"] as const).map((value) => ({
                value,
                label: shell(`themes.${value}`),
              }))}
              onValueChange={(value) => {
                const next = value as Theme;
                setTheme(next);
                if (next === "system") document.documentElement.removeAttribute("data-theme");
                else document.documentElement.setAttribute("data-theme", next);
                save({ theme: next });
              }}
            />
          )}
        </Field>
      </div>
    </SectionCard>
  );
}
