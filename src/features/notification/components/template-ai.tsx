"use client";

import { useTranslations } from "next-intl";
import { AiComplete, type AiCompletion } from "@/features/ai-complete";

/** "Complete with AI" of a notification, with the names its fields have on the screen. */
export function TemplateAi({ ai }: { ai: AiCompletion }) {
  const t = useTranslations("notification");
  return (
    <AiComplete
      ai={ai}
      labels={{ fieldOf: (name) => (t.has(`fields.${name}`) ? t(`fields.${name}`) : name) }}
      example={t("versions.aiExample")}
    />
  );
}
