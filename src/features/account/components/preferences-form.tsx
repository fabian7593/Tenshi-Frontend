"use client";

import { useTranslations } from "next-intl";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { Field, Select, toast } from "@/components/ui";
import { SectionCard } from "./section-card";

type Theme = "light" | "dark" | "system";
type Save = (input: { language?: string; theme?: Theme }) => Promise<{ ok: boolean }>;

/** Language and theme. They change the page at once and are saved for the next sign-in. */
export function PreferencesForm({
  locale,
  locales,
  theme: initialTheme,
  setPreference,
}: {
  locale: string;
  locales: readonly string[];
  theme: Theme;
  setPreference: Save;
}) {
  const t = useTranslations("account.preferences");
  const shell = useTranslations("shell");
  const router = useRouter();
  const [theme, setTheme] = useState<Theme>(initialTheme);
  const [language, setLanguage] = useState(locale);
  const [, startTransition] = useTransition();

  const save = (change: { language?: string; theme?: Theme }) => {
    startTransition(async () => {
      const result = await setPreference(change);
      toast(
        result.ok
          ? { title: t("saved"), tone: "success" }
          : { title: shell("preferenceNotSaved"), tone: "danger" },
      );
      if (change.language !== undefined) router.refresh();
    });
  };
  return (
    <SectionCard title={t("title")} description={t("description")}>
      <div className="grid max-w-xl gap-5 md:grid-cols-2">
        <Field label={t("language")}>
          {(control) => (
            <Select
              id={control.id}
              label={t("language")}
              value={language}
              options={locales.map((value) => ({ value, label: shell(`languages.${value}`) }))}
              onValueChange={(value) => {
                setLanguage(value);
                save({ language: value });
              }}
            />
          )}
        </Field>
        <Field label={t("theme")}>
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
