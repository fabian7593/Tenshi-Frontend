"use client";

import { useLocale } from "next-intl";
import { useMemo } from "react";
import { currencyOptions } from "@/lib/i18n/currency";
import { Combobox, type ComboboxProps } from "./combobox";

/**
 * A currency chosen by its name in the language of the person ("Dólar estadounidense (USD)"), with search: nobody writes a
 * code of three letters. [first] go at the top (the currency of the app, the one chosen); the rest follow by name.
 */
export function CurrencySelect({
  first = [],
  ...props
}: Omit<ComboboxProps, "options"> & { first?: readonly string[] }) {
  const locale = useLocale();
  // The codes at the top, as one text: a new array of the same codes does not draw the list again
  const top = [...first, props.value].join(",");
  const options = useMemo(() => currencyOptions(locale, top.split(",")), [locale, top]);
  return <Combobox {...props} options={options} />;
}
