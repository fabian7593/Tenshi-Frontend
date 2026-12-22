"use client";

import { Check } from "lucide-react";
import { useTranslations } from "next-intl";
import { cn, Field, Input } from "@/components/ui";
import { colorOf, DEFAULT_COLOR, textOn } from "../rules";

/** The colors offered at once: enough contrast with white text in all of them. */
const SWATCHES = [
  ["green", DEFAULT_COLOR],
  ["blue", "#1d4ed8"],
  ["indigo", "#4338ca"],
  ["violet", "#7c3aed"],
  ["pink", "#be185d"],
  ["red", "#b91c1c"],
  ["orange", "#c2410c"],
  ["black", "#1f2937"],
] as const;

/**
 * The color of the chat: some to choose with one click, any other one in the picker of the browser, and its code folded,
 * for who got one from the person that makes the website. Nobody has to know what a code of a color is.
 */
export function ColorPicker({
  value,
  onChange,
  id,
  describedBy,
}: {
  value: string | null;
  onChange: (value: string) => void;
  /** The id of the label of the field: it names the picker of any other color. */
  id: string;
  describedBy: string | undefined;
}) {
  const t = useTranslations("customerChat.settings.color");
  const color = colorOf(value) ?? DEFAULT_COLOR;
  const own = !SWATCHES.some(([, swatch]) => swatch === color);
  return (
    <div className="flex flex-col gap-3">
      <div
        role="group"
        aria-label={t("swatches")}
        aria-describedby={describedBy}
        className="flex flex-wrap items-center gap-2"
      >
        {SWATCHES.map(([name, swatch]) => (
          <button
            key={name}
            type="button"
            aria-label={t(`names.${name}`)}
            aria-pressed={swatch === color}
            title={t(`names.${name}`)}
            onClick={() => {
              onChange(swatch);
            }}
            style={{ backgroundColor: swatch, color: textOn(swatch) }}
            className={cn(
              "grid size-9 cursor-pointer place-items-center rounded-full outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-bg",
              swatch === color && "ring-2 ring-accent ring-offset-2 ring-offset-bg",
            )}
          >
            {swatch === color ? <Check className="size-4" aria-hidden="true" /> : null}
          </button>
        ))}
        <label
          className={cn(
            "flex cursor-pointer items-center gap-2 rounded-full border border-border py-1 pr-3 pl-1 text-sm focus-within:ring-2 focus-within:ring-ring",
            own && "border-accent",
          )}
        >
          <input
            id={id}
            type="color"
            aria-label={t("picker")}
            value={color}
            onChange={(event) => {
              onChange(event.target.value);
            }}
            className="size-7 shrink-0 cursor-pointer rounded-full border-0 bg-transparent p-0"
          />
          {t("own")}
        </label>
      </div>
      <details className="text-sm">
        <summary className="cursor-pointer text-muted">{t("code")}</summary>
        <div className="mt-2 max-w-xs">
          <Field label={t("codeLabel")} hint={t("codeHint")}>
            {(control) => (
              <Input
                {...control}
                value={value ?? ""}
                placeholder={DEFAULT_COLOR}
                maxLength={7}
                autoComplete="off"
                spellCheck={false}
                onChange={(event) => {
                  onChange(event.target.value);
                }}
              />
            )}
          </Field>
        </div>
      </details>
    </div>
  );
}
