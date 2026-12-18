"use client";

import { useTranslations } from "next-intl";
import { useState } from "react";
import { Button, Dialog } from "@/components/ui";
import { languageName } from "@/lib/i18n/languages";
import { isTexts, type AiValue } from "../rules";
import type { AiCompletion } from "../use-ai-complete";

/** How the form calls its fields and their values. */
export interface AiLabels {
  fieldOf: (name: string) => string;
  /** The text of a value that is not a text (an option, a yes or no); without it, the one of the review. */
  textOf?: (name: string, value: Exclude<AiValue, object>) => string | undefined;
}

type Part = { language: string | null; next: string; before: string };

/**
 * "Review field by field": one field at a time, in every language it has, with what the form says now beside what the AI
 * suggests. Deciding goes to the next one, and after the last one it closes. Closing it before leaves the rest as they were.
 */
export function AiReview({
  ai,
  labels,
  onClose,
}: {
  ai: AiCompletion;
  labels: AiLabels;
  onClose: () => void;
}) {
  const t = useTranslations("aiComplete");
  // "2 of 5" counts what there was when the review began, not what is left
  const [total] = useState(ai.pending.length);
  const name = ai.pending[0];
  if (name === undefined) return null;
  const last = ai.pending.length === 1;
  const field = labels.fieldOf(name);

  const textOf = (value: AiValue | undefined): string => {
    if (value === undefined || isTexts(value)) return "";
    if (typeof value === "object") return value.join(", ");
    const own = labels.textOf?.(name, value);
    if (own !== undefined) return own;
    return typeof value === "boolean" ? t(value ? "yes" : "no") : String(value);
  };
  const value = ai.suggestions[name];
  const now = ai.current[name];
  const parts: Part[] = isTexts(value)
    ? Object.entries(value).map(([language, next]) => ({
        language,
        next,
        before: isTexts(now) ? (now[language] ?? "") : "",
      }))
    : [{ language: null, next: textOf(value), before: textOf(now) }];

  const decide = (settle: (names: readonly string[]) => void) => {
    settle([name]);
    if (last) onClose();
  };
  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open) onClose();
      }}
      title={t("reviewTitle")}
      description={t("reviewBody")}
      className="max-w-xl"
      footer={
        <>
          <Button
            onClick={() => {
              decide(ai.discard);
            }}
          >
            {t("discard")}
          </Button>
          <Button
            variant="primary"
            onClick={() => {
              decide(ai.accept);
            }}
          >
            {last ? t("accept") : t("acceptNext")}
          </Button>
        </>
      }
    >
      {/* A screen reader hears the next field when the last one is decided: the focus stays on the buttons */}
      <div aria-live="polite" className="flex min-w-0 flex-col gap-3" data-testid="ai-review">
        <p className="m-0 flex flex-wrap items-baseline justify-between gap-x-3">
          <span className="font-semibold">{field}</span>
          <span className="text-[13px] text-muted">
            {t("reviewStep", { step: total - ai.pending.length + 1, total })}
          </span>
        </p>
        <ul className="m-0 flex list-none flex-col gap-3 p-0">
          {parts.map((part) => (
            <li key={part.language ?? "-"} className="rounded-md border border-border p-3">
              {part.language === null ? null : (
                <p lang={part.language} className="m-0 mb-1 text-[13px] font-semibold text-muted">
                  {languageName(part.language)}
                </p>
              )}
              <p
                lang={part.language ?? undefined}
                className="m-0 text-sm whitespace-pre-line [overflow-wrap:anywhere]"
              >
                {part.next}
              </p>
              {part.before === "" ? null : (
                <p className="m-0 mt-2 text-[13px] whitespace-pre-line text-muted [overflow-wrap:anywhere]">
                  {t("before", { text: part.before })}
                </p>
              )}
            </li>
          ))}
        </ul>
      </div>
    </Dialog>
  );
}
