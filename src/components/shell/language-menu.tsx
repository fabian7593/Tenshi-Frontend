"use client";

import { Languages } from "lucide-react";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { useTransition } from "react";
import {
  Button,
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuTrigger,
  toast,
} from "@/components/ui";
import { languageName } from "@/lib/i18n/languages";
import { openWholePage } from "@/lib/whole-page";
import type { ShellActions } from "./types";

/** The address of the page in each language, where it has one (the landing, `lib/i18n/address`). */
export type LanguageLinks = Readonly<Record<string, string>>;

/**
 * Chooses a language: saved, and the page renders again in it. With `links` it goes to the address of the page in that
 * language, which keeps the choice by itself.
 */
export function useLanguageChoice(
  locale: string,
  setPreference: ShellActions["setPreference"],
  links?: LanguageLinks,
) {
  const t = useTranslations("shell");
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const choose = (value: string) => {
    if (value === locale) return;
    const address = links?.[value];
    if (address !== undefined) {
      openWholePage(address);
      return;
    }
    startTransition(async () => {
      const saved = await setPreference({ language: value });
      if (!saved.ok) toast({ title: t("preferenceNotSaved"), tone: "danger" });
      router.refresh();
    });
  };
  return { choose, pending };
}

/**
 * Language menu: each language by its name in its own language. The page renders again in the new language without a full
 * reload. With one language there is nothing to choose, so there is no menu.
 */
export function LanguageMenu({
  locale,
  locales,
  setPreference,
  compact = false,
  links,
}: {
  locale: string;
  locales: readonly string[];
  setPreference: ShellActions["setPreference"];
  compact?: boolean;
  links?: LanguageLinks;
}) {
  const t = useTranslations("shell");
  const { choose, pending } = useLanguageChoice(locale, setPreference, links);
  if (locales.length < 2) return null;
  const [name, region] = languageName(locale).split(" (");

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button
          variant="secondary"
          aria-label={`${t("language")}: ${languageName(locale)}`}
          aria-busy={pending || undefined}
        >
          <Languages aria-hidden="true" />
          {compact ? null : (
            <span aria-hidden="true">
              {name}
              {/* "Português (Brasil)": the region does not fit next to the logo of a phone; the menu says it */}
              {region === undefined ? null : <span className="max-sm:hidden"> ({region}</span>}
            </span>
          )}
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent className="min-w-44">
        <DropdownMenuRadioGroup value={locale} onValueChange={choose}>
          {locales.map((value) => (
            <DropdownMenuRadioItem key={value} value={value} lang={value}>
              {languageName(value)}
            </DropdownMenuRadioItem>
          ))}
        </DropdownMenuRadioGroup>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
