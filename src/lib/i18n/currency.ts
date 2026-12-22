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
 * The name of a currency in the language of the person, as a sentence says it before an amount ("US dollars", "dólares
 * estadounidenses", "米ドル"): what a form writes instead of a code of three letters. A code the browser does not name
 * stays as it came.
 */
export function currencyName(currency: string, locale: string): string {
  try {
    const name = new Intl.NumberFormat(locale, {
      style: "currency",
      currency,
      currencyDisplay: "name",
    })
      .formatToParts(2)
      .filter((part) => part.type === "currency")
      .map((part) => part.value)
      .join("")
      .trim();
    if (name === "") return currency;
    // Portuguese writes it in lower case inside a sentence ("em dólares americanos"); Intl starts it with a capital
    return locale.startsWith("pt")
      ? `${name.charAt(0).toLocaleLowerCase(locale)}${name.slice(1)}`
      : name;
  } catch {
    return currency;
  }
}
