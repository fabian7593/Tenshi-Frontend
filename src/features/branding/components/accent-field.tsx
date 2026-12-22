"use client";

import { Check } from "lucide-react";
import { useTranslations } from "next-intl";
import { Button, Field, Input } from "@/components/ui";
import { cn } from "@/components/ui/cn";
import { BRAND_BACKGROUNDS } from "@/lib/design/brand";
import { useFieldHelp } from "@/lib/i18n/use-field-help";
import { ACCENT_CHOICES } from "../palette";

/**
 * The color of the company: ready colors first, any other one with the picker of the browser, and the code of the color
 * (what a design guide gives) folded under them. The code is the field the form sends.
 */
export function AccentField({
  accent,
  valid,
  editable,
  error,
  onChange,
}: {
  /** What the code says now, as it was typed. */
  accent: string;
  /** The color it means, or `null` when it is empty or not a color. */
  valid: string | null;
  editable: boolean;
  error?: string;
  onChange: (value: string) => void;
}) {
  const t = useTranslations("branding.color");
  const help = useFieldHelp("branding.help");
  const invalid = accent.trim() !== "" && valid === null;
  const problem = error ?? (invalid ? t("invalid") : undefined);
  return (
    <div className="flex flex-col gap-2">
      <Field label={t("label")} hint={t("hint")} error={problem} {...help("color", t("label"))}>
        {(control) => (
          <div
            role="group"
            aria-label={t("label")}
            aria-describedby={control["aria-describedby"]}
            className="flex flex-wrap items-center gap-2"
          >
            {ACCENT_CHOICES.map((choice) => {
              const chosen = valid === choice.value;
              return (
                <button
                  key={choice.name}
                  type="button"
                  disabled={!editable}
                  aria-pressed={chosen}
                  aria-label={t(`names.${choice.name}`)}
                  title={t(`names.${choice.name}`)}
                  onClick={() => {
                    onChange(choice.value);
                  }}
                  className={cn(
                    "grid size-11 cursor-pointer place-items-center rounded-full border-4 border-surface outline-none",
                    "ring-1 ring-border transition-shadow duration-[var(--duration)] hover:ring-2 focus-visible:ring-2 focus-visible:ring-ring",
                    "disabled:cursor-not-allowed disabled:opacity-50",
                    chosen && "ring-2 ring-text",
                  )}
                  style={{ backgroundColor: choice.value }}
                >
                  {chosen ? <Check className="size-4 text-white" aria-hidden="true" /> : null}
                </button>
              );
            })}
            <label className="flex min-h-11 cursor-pointer items-center gap-2 text-sm">
              <input
                type="color"
                aria-label={t("picker")}
                value={valid ?? BRAND_BACKGROUNDS.dark}
                disabled={!editable}
                onChange={(event) => {
                  onChange(event.target.value);
                }}
                className="h-10 w-14 shrink-0 cursor-pointer rounded-md border border-border bg-surface p-1 disabled:cursor-not-allowed disabled:opacity-50"
              />
              <span aria-hidden="true">{t("other")}</span>
            </label>
            {editable && accent.trim() !== "" ? (
              <Button
                type="button"
                variant="ghost"
                onClick={() => {
                  onChange("");
                }}
              >
                {t("reset")}
              </Button>
            ) : null}
          </div>
        )}
      </Field>
      <details className="text-[13px]" open={problem === undefined ? undefined : true}>
        <summary className="w-fit cursor-pointer text-muted">{t("write")}</summary>
        <Input
          name="accent_color"
          value={accent}
          placeholder="#1a73e8"
          maxLength={9}
          readOnly={!editable}
          autoComplete="off"
          spellCheck={false}
          aria-label={t("code")}
          aria-invalid={problem === undefined ? undefined : true}
          className="mt-2 max-w-48"
          onChange={(event) => {
            onChange(event.target.value);
          }}
        />
      </details>
    </div>
  );
}
