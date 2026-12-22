/**
 * The decimals of each currency: the ONE place of this web that knows them (specs/110, section 20). It is the table of
 * the backend (`tenshi/payments/Money.ts`, ISO 4217), because the backend decides what the integer 3500000 of COP means.
 * `Intl` must not be asked: its table is another one (it writes COP, IDR and HUF without decimals, and the version of
 * the browser may differ from the one of the server), and an amount would be read and stored a hundred times smaller.
 */

const ZERO_DECIMALS = new Set(
  "BIF CLP DJF GNF ISK JPY KMF KRW PYG RWF UGX UYI VND VUV XAF XOF XPF".split(" "),
);
const THREE_DECIMALS = new Set("BHD IQD JOD KWD LYD OMR TND".split(" "));

/** How many digits the minor unit of a currency has: 2 for USD and COP, 0 for JPY, 3 for KWD. */
export function currencyDecimals(currency: string): number {
  const code = currency.toUpperCase();
  if (ZERO_DECIMALS.has(code)) return 0;
  return THREE_DECIMALS.has(code) ? 3 : 2;
}

/**
 * Writes an amount in minor units in its currency and the language of the person. `cents`: "always" writes "$7.00",
 * "needed" writes "$7" (and "$7.50" when there are cents). A code that is not a currency is written as it came.
 */
export function formatMinorUnits(
  minor: number,
  currency: string,
  locale: string,
  cents: "always" | "needed",
): string {
  const digits = currencyDecimals(currency);
  const least = cents === "needed" && minor % 10 ** digits === 0 ? 0 : digits;
  try {
    return new Intl.NumberFormat(locale, {
      style: "currency",
      currency,
      minimumFractionDigits: least,
      maximumFractionDigits: digits,
    }).format(minor / 10 ** digits);
  } catch {
    return `${String(minor)} ${currency}`;
  }
}

/**
 * What something cost in US dollars, with the decimals a small amount needs: 0.0042 is not 0.00. Only for the costs the
 * platform reads (the AI, in dollars and not in minor units); a price goes through `formatMinorUnits`.
 */
export function formatUsd(value: number, locale: string): string {
  const small = value !== 0 && Math.abs(value) < 0.1;
  return new Intl.NumberFormat(locale, {
    style: "currency",
    currency: "USD",
    minimumFractionDigits: 2,
    maximumFractionDigits: small ? 4 : 2,
  }).format(value);
}

/**
 * Every currency the browser knows, named in [locale] ("Dólar estadounidense (USD)"), for a list to choose from (only the
 * names come from `Intl`, never the decimals): [first] at the top, then the rest by name. A code the browser does not name
 * keeps its code.
 */
export function currencyOptions(
  locale: string,
  first: readonly string[] = [],
): { value: string; label: string }[] {
  let names: Intl.DisplayNames | null = null;
  try {
    names = new Intl.DisplayNames([locale], { type: "currency" });
  } catch {
    names = null;
  }
  const label = (code: string) => {
    const name = names?.of(code);
    if (name === undefined || name === code) return code;
    // A list starts each name with a capital ("dólar estadounidense" is "Dólar estadounidense (USD)")
    return `${name.charAt(0).toLocaleUpperCase(locale)}${name.slice(1)} (${code})`;
  };
  const top = [...new Set(first.filter((code) => /^[A-Z]{3}$/.test(code)))];
  const known =
    typeof Intl.supportedValuesOf === "function" ? Intl.supportedValuesOf("currency") : [];
  const rest = known
    .filter((code) => !top.includes(code))
    .map((code) => ({ value: code, label: label(code) }))
    .sort((a, b) => a.label.localeCompare(b.label, locale));
  return [...top.map((code) => ({ value: code, label: label(code) })), ...rest];
}
