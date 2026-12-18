"use client";

import { Sparkles } from "lucide-react";
import { useTranslations } from "next-intl";
import { useRef, type ReactNode } from "react";
import { Badge, Button } from "@/components/ui";
import { cn } from "@/components/ui/cn";
import { isTexts } from "../rules";
import type { AiCompletion } from "../use-ai-complete";

/**
 * Goes around a field the AI may fill. While its value is a suggestion the field is marked, for the eyes and for a screen
 * reader, with "Accept" and "Discard" under it; the rest of the time it draws only the field.
 */
export function AiField({
  ai,
  name,
  label,
  language,
  children,
}: {
  ai: AiCompletion;
  /** The name of the field in the registered form. */
  name: string;
  /** What the person calls it. */
  label: string;
  /** The language on screen, for a field with one text per language. */
  language?: string;
  children: ReactNode;
}) {
  const t = useTranslations("aiComplete");
  const box = useRef<HTMLDivElement>(null);
  const marked = ai.suggested(name, language) !== undefined;
  const value = ai.suggestions[name];
  const languages = isTexts(value) ? Object.keys(value).length : 1;
  const decide = (settle: (names: readonly string[]) => void) => {
    settle([name]);
    // The buttons go away: the focus stays in the field they were about
    box.current?.querySelector<HTMLElement>("input, textarea, [role=combobox], button")?.focus();
  };
  return (
    <div
      ref={box}
      {...(marked ? { role: "group", "aria-label": t("suggestedField", { field: label }) } : {})}
      className={cn(
        "flex flex-col gap-2",
        marked && "-mx-3 rounded-md border border-accent/40 bg-accent-soft p-3",
      )}
      data-ai-suggested={marked ? name : undefined}
    >
      {children}
      {marked ? (
        <div className="flex flex-wrap items-center gap-2">
          <Badge tone="accent" className="me-auto gap-1.5 bg-surface [&_svg]:size-3.5">
            <Sparkles aria-hidden="true" />
            {languages > 1 ? t("suggestedLanguages", { count: languages }) : t("suggested")}
          </Badge>
          <Button
            size="sm"
            variant="ghost"
            className="max-md:min-h-10"
            aria-label={t("discardField", { field: label })}
            onClick={() => {
              decide(ai.discard);
            }}
          >
            {t("discard")}
          </Button>
          <Button
            size="sm"
            className="max-md:min-h-10"
            aria-label={t("acceptField", { field: label })}
            onClick={() => {
              decide(ai.accept);
            }}
          >
            {t("accept")}
          </Button>
        </div>
      ) : null}
    </div>
  );
}
