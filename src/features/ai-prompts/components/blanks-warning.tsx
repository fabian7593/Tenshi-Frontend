"use client";

import { useFormatter, useTranslations } from "next-intl";
import { InlineAlert } from "@/components/ui";

/**
 * A version that asks the app for something the one that answers does not: if the code does not send it, the AI stops
 * answering. It is said before publishing or testing, not after.
 */
export function BlanksWarning({ names }: { names: readonly string[] }) {
  const t = useTranslations("aiPrompts.blanks");
  const format = useFormatter();
  if (names.length === 0) return null;
  return (
    <InlineAlert tone="warning">
      {t("new", { names: format.list(names.map((name) => `{{${name}}}`)) })}
    </InlineAlert>
  );
}
