"use client";

import * as PopoverPrimitive from "@radix-ui/react-popover";
import { Command } from "cmdk";
import { Check, ChevronDown } from "lucide-react";
import {
  AsYouType,
  getCountries,
  getCountryCallingCode,
  parsePhoneNumberFromString,
  type CountryCode,
} from "libphonenumber-js/min";
import { useLocale, useTranslations } from "next-intl";
import { useEffect, useMemo, useRef, useState, type ComponentType, type SVGProps } from "react";
import { cn } from "./cn";
import type { FieldControlProps } from "./field";

type FlagComponent = ComponentType<SVGProps<SVGSVGElement> & { title?: string }>;
type FlagMap = Record<string, FlagComponent>;

let flagsPromise: Promise<FlagMap> | null = null;
/** The flags are SVG (Windows does not draw flag emoji); they load once, the first time a phone field shows. */
function loadFlags(): Promise<FlagMap> {
  flagsPromise ??= import("country-flag-icons/react/3x2").then((module) => module as FlagMap);
  return flagsPromise;
}

function Flag({
  flags,
  code,
  className,
}: {
  flags: FlagMap | null;
  code: string;
  className?: string;
}) {
  const Component = flags?.[code];
  const base = cn("h-3.5 w-5 shrink-0 rounded-[2px]", className);
  if (Component === undefined) return <span aria-hidden="true" className={cn(base, "bg-border")} />;
  return <Component aria-hidden="true" className={base} />;
}

export interface PhoneInputProps extends Partial<FieldControlProps> {
  /** Accessible name of the number input. */
  label: string;
  /** The number in E.164 (`+50688887777`), or empty. Controlled. */
  value?: string;
  /** The same, when the field is not controlled. */
  defaultValue?: string;
  /** Called with the E.164 number while it is valid, and with an empty text otherwise. */
  onValueChange?: (e164: string) => void;
  /** The country shown first (ISO 3166-1 alpha-2). */
  defaultCountry?: string;
  /** Name of the hidden input that carries the E.164 value in a form. */
  name?: string;
  disabled?: boolean;
  className?: string;
}

const DEFAULT_COUNTRY = "CR";

function split(value: string, fallback: CountryCode): { country: CountryCode; national: string } {
  const parsed = value === "" ? undefined : parsePhoneNumberFromString(value, fallback);
  if (parsed?.country === undefined)
    return { country: fallback, national: new AsYouType(fallback).input(value) };
  return {
    country: parsed.country,
    national: new AsYouType(parsed.country).input(parsed.nationalNumber),
  };
}

/**
 * A phone field with a country: flag, name (in the language of the app) and calling code; search by name or code;
 * the number is formatted as it is typed and the value that leaves is E.164. Works inside `Field`.
 */
export function PhoneInput({
  label,
  value,
  defaultValue = "",
  onValueChange,
  defaultCountry = DEFAULT_COUNTRY,
  name,
  disabled,
  className,
  id,
  ...aria
}: PhoneInputProps) {
  const t = useTranslations("ui.phone");
  const locale = useLocale();
  const fallback = (
    getCountries().includes(defaultCountry as CountryCode) ? defaultCountry : DEFAULT_COUNTRY
  ) as CountryCode;
  const initial = useMemo(() => split(value ?? defaultValue, fallback), []); // eslint-disable-line react-hooks/exhaustive-deps
  const [country, setCountry] = useState<CountryCode>(initial.country);
  const [national, setNational] = useState(initial.national);
  const [emitted, setEmitted] = useState(value ?? defaultValue);
  const [open, setOpen] = useState(false);
  const [touched, setTouched] = useState(false);
  const [flags, setFlags] = useState<FlagMap | null>(null);
  const numberRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    let alive = true;
    void loadFlags().then((map) => {
      if (alive) setFlags(map);
    });
    return () => {
      alive = false;
    };
  }, []);

  // A controlled value that changed from outside (not by typing here) replaces the shown number.
  if (value !== undefined && value !== emitted) {
    const next = split(value, fallback);
    setCountry(next.country);
    setNational(next.national);
    setEmitted(value);
  }

  const names = useMemo(() => {
    let display: Intl.DisplayNames | null = null;
    try {
      display = new Intl.DisplayNames([locale], { type: "region" });
    } catch {
      display = null;
    }
    return getCountries()
      .map((code) => ({
        code,
        name: display?.of(code) ?? code,
        dial: getCountryCallingCode(code),
      }))
      .sort((a, b) => a.name.localeCompare(b.name, locale));
  }, [locale]);
  const current = names.find((entry) => entry.code === country);

  const commit = (nextCountry: CountryCode, text: string) => {
    const typer = new AsYouType(nextCountry);
    const shown = typer.input(text);
    const number = typer.getNumber();
    const e164 = number?.isValid() === true ? number.number : "";
    setCountry(nextCountry);
    setNational(shown);
    setEmitted(e164);
    onValueChange?.(e164);
  };

  const invalid = touched && national.replace(/\D/g, "") !== "" && emitted === "";
  const describedBy = [aria["aria-describedby"], invalid ? `${id ?? "phone"}-invalid` : null]
    .filter(Boolean)
    .join(" ");

  return (
    <div className={cn("flex min-w-0 max-w-full flex-col gap-1.5", className)}>
      <div
        className={cn(
          "flex h-[46px] w-full min-w-0 items-stretch rounded-md border bg-surface-2 transition-colors duration-[var(--duration)]",
          "focus-within:border-accent hover:border-accent",
          invalid || aria["aria-invalid"] === true ? "border-danger" : "border-border",
        )}
      >
        <PopoverPrimitive.Root open={open} onOpenChange={setOpen}>
          <PopoverPrimitive.Trigger
            type="button"
            role="combobox"
            aria-expanded={open}
            aria-label={t("country")}
            disabled={disabled}
            className="inline-flex shrink-0 cursor-pointer items-center gap-1.5 rounded-s-md border-e border-border px-3 text-sm text-text outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:cursor-not-allowed disabled:opacity-50"
          >
            <Flag flags={flags} code={country} />
            <span data-testid="phone-dial" className="tabular-nums text-muted">
              +{current?.dial}
            </span>
            <ChevronDown className="size-4 text-muted" aria-hidden="true" />
          </PopoverPrimitive.Trigger>
          <PopoverPrimitive.Portal>
            <PopoverPrimitive.Content
              sideOffset={6}
              align="start"
              collisionPadding={12}
              onCloseAutoFocus={(event) => {
                event.preventDefault();
                numberRef.current?.focus();
              }}
              className="z-50 w-80 max-w-[calc(100vw-1.5rem)] overflow-hidden rounded-md border border-border bg-surface shadow-pop animate-[tw-pop-in_var(--duration)_var(--ease)]"
            >
              <Command>
                <Command.Input
                  placeholder={t("search")}
                  aria-label={t("search")}
                  className="h-11 w-full border-b border-border bg-transparent px-3 text-sm text-text outline-none placeholder:text-muted/80"
                />
                <Command.List className="max-h-60 overflow-y-auto scroll-thin p-1">
                  <Command.Empty className="px-3 py-4 text-center text-sm text-muted">
                    {t("noResults")}
                  </Command.Empty>
                  {names.map((entry) => (
                    <Command.Item
                      key={entry.code}
                      value={`${entry.name} +${entry.dial} ${entry.code}`}
                      onSelect={() => {
                        commit(entry.code, national.replace(/\D/g, ""));
                        setOpen(false);
                      }}
                      className="relative flex min-h-10 cursor-pointer select-none items-center gap-2.5 rounded-sm px-2 py-2 text-sm data-[selected=true]:bg-surface-hover active:bg-accent-soft"
                    >
                      <Flag flags={flags} code={entry.code} />
                      <span className="min-w-0 flex-1 truncate">{entry.name}</span>
                      <span className="tabular-nums text-muted">+{entry.dial}</span>
                      {entry.code === country ? (
                        <Check className="size-4 text-accent" aria-hidden="true" />
                      ) : null}
                    </Command.Item>
                  ))}
                </Command.List>
              </Command>
            </PopoverPrimitive.Content>
          </PopoverPrimitive.Portal>
        </PopoverPrimitive.Root>
        <input
          ref={numberRef}
          id={id}
          type="tel"
          inputMode="tel"
          autoComplete="tel-national"
          aria-label={id === undefined ? label : undefined}
          aria-describedby={describedBy === "" ? undefined : describedBy}
          aria-invalid={invalid || aria["aria-invalid"] === true ? true : undefined}
          aria-required={aria["aria-required"]}
          disabled={disabled}
          value={national}
          onChange={(event) => {
            commit(country, event.target.value);
          }}
          onBlur={() => {
            setTouched(true);
          }}
          className="h-full w-0 min-w-0 flex-1 rounded-e-md bg-transparent px-3.5 text-[15px] text-text outline-none placeholder:text-muted/80 disabled:opacity-60"
        />
      </div>
      {name === undefined ? null : <input type="hidden" name={name} value={emitted} />}
      {invalid ? (
        <p
          id={`${id ?? "phone"}-invalid`}
          role="alert"
          className="text-[13px] font-medium text-danger"
        >
          {t("invalid", { country: current?.name ?? country })}
        </p>
      ) : null}
    </div>
  );
}
