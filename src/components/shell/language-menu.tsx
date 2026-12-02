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
import type { ShellActions } from "./types";

/** Language menu. The page renders again in the new language without a full reload. */
export function LanguageMenu({
  locale,
  locales,
  setPreference,
  compact = false,
}: {
  locale: string;
  locales: readonly string[];
  setPreference: ShellActions["setPreference"];
  compact?: boolean;
}) {
  const t = useTranslations("shell");
  const router = useRouter();
  const [pending, startTransition] = useTransition();

  const choose = (value: string) => {
    if (value === locale) return;
    startTransition(async () => {
      const saved = await setPreference({ language: value });
      if (!saved.ok) toast({ title: t("preferenceNotSaved"), tone: "danger" });
      router.refresh();
    });
  };

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button
          variant="secondary"
          aria-label={`${t("language")}: ${t(`languages.${locale}`)}`}
          aria-busy={pending || undefined}
        >
          <Languages aria-hidden="true" />
          {compact ? null : <span aria-hidden="true">{t(`languages.${locale}`)}</span>}
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent className="min-w-44">
        <DropdownMenuRadioGroup value={locale} onValueChange={choose}>
          {locales.map((value) => (
            <DropdownMenuRadioItem key={value} value={value} lang={value}>
              {t(`languages.${value}`)}
            </DropdownMenuRadioItem>
          ))}
        </DropdownMenuRadioGroup>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
