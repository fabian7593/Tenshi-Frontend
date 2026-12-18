"use client";

import { useTranslations } from "next-intl";
import { CopyButton } from "@/components/ui";

/** A text of the AI as it is written, with its lines, and a button that copies it. */
export function TextBox({ label, text }: { label: string; text: string }) {
  const t = useTranslations("aiPrompts.text");
  return (
    <section
      aria-label={label}
      className="relative rounded-md border border-border bg-surface-2"
      data-testid="prompt-text"
    >
      <CopyButton
        value={text}
        label={t("copy")}
        copiedLabel={t("copied")}
        className="absolute right-1 top-1 bg-surface-2"
      />
      <p className="m-0 whitespace-pre-wrap p-4 pr-14 font-mono text-[13px] leading-6 [overflow-wrap:anywhere]">
        {text}
      </p>
    </section>
  );
}
