"use client";

import { ChevronDown } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { Field, NumberField } from "@/components/ui";
import { useHelp } from "@/lib/i18n/use-help";
import type { ScheduleDraft } from "../rules";
import { ZoneField } from "./when-fields";

/** What almost nobody changes: the clock of the hour and the most credits each time. Closed until it is asked for. */
export function MoreOptions({
  draft,
  open,
  onOpen,
  credits,
  wrong,
  onChange,
}: {
  draft: ScheduleDraft;
  open: boolean;
  onOpen: (open: boolean) => void;
  /** The most credits each time may use, and what counts when the box is empty (0: no cap); null: this one spends none. */
  credits: { max: number; whenEmpty: number } | null;
  /** The credits that are written are not valid. */
  wrong: boolean;
  onChange: (change: Partial<ScheduleDraft>) => void;
}) {
  const t = useTranslations("schedules.form");
  const help = useHelp("schedules.help");
  const locale = useLocale();
  return (
    <details
      open={open}
      onToggle={(event) => {
        onOpen(event.currentTarget.open);
      }}
      className="group"
      data-testid="schedule-more"
    >
      <summary className="flex min-h-11 cursor-pointer list-none items-center gap-1.5 text-sm font-medium text-accent [&::-webkit-details-marker]:hidden">
        {t("more")}
        <ChevronDown
          className="size-4 shrink-0 transition-transform group-open:rotate-180"
          aria-hidden
        />
      </summary>
      <div className="flex flex-col gap-4 pt-2">
        <ZoneField draft={draft} onChange={onChange} />
        {credits === null ? null : (
          <Field
            label={t("credits")}
            hint={
              credits.whenEmpty > 0
                ? t("creditsHint", { max: credits.max, count: credits.whenEmpty })
                : t("creditsHintNone", { max: credits.max })
            }
            error={wrong ? t("problem.credits", { max: credits.max }) : undefined}
            {...help("credits", t("credits"))}
          >
            {(control) => (
              <NumberField
                {...control}
                locale={locale}
                value={draft.credits}
                min={1}
                max={credits.max}
                placeholder={
                  credits.whenEmpty > 0 ? credits.whenEmpty.toLocaleString(locale) : undefined
                }
                onValueChange={(value) => {
                  onChange({ credits: value });
                }}
              />
            )}
          </Field>
        )}
      </div>
    </details>
  );
}
