"use client";

import { getCountries } from "libphonenumber-js/min";
import { useLocale } from "next-intl";
import { useMemo } from "react";
import { Combobox, type ComboboxProps } from "./combobox";

/** Every country, named in [locale] ("Costa Rica"), by name; a code the browser does not name keeps its code. */
export function countryOptions(locale: string): { value: string; label: string }[] {
  let names: Intl.DisplayNames | null = null;
  try {
    names = new Intl.DisplayNames([locale], { type: "region" });
  } catch {
    names = null;
  }
  return getCountries()
    .map((code) => ({ value: code, label: names?.of(code) ?? code }))
    .sort((a, b) => a.label.localeCompare(b.label, locale));
}

/**
 * A country chosen by its name in the language of the person, with search: nobody writes a code of two letters. The value
 * is the ISO 3166 code ("CR"); [emptyLabel] is the first choice, for a country that is not given.
 */
export function CountrySelect({
  emptyLabel,
  ...props
}: Omit<ComboboxProps, "options"> & { emptyLabel: string }) {
  const locale = useLocale();
  const options = useMemo(
    () => [{ value: "", label: emptyLabel }, ...countryOptions(locale)],
    [locale, emptyLabel],
  );
  return <Combobox {...props} options={options} />;
}
