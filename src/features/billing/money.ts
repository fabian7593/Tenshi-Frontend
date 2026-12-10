/**
 * Money of the price screens (specs/100-phase-2-saas.md, section 1). The backend keeps every amount as an integer in
 * minor units (`700` is US$7.00). The person types decimals; the web converts them ONCE, with whole-number arithmetic
 * on the text (never `Number * 100`, which gives 1998.9999999999998 for 19.99) and sends the integer.
 */

/** This phase sells in US dollars only (specs/100-phase-2-saas.md, section 7); the backend keeps the `currency` field. */
export const DEFAULT_CURRENCY = "USD";

/** Most whole digits of an amount: with two decimals it stays far below `Number.MAX_SAFE_INTEGER`. */
export const MAX_WHOLE_DIGITS = 9;

/** How many digits the minor unit of a currency has (2 for USD, 0 for JPY); 2 when the currency is unknown. */
export function minorDigits(currency: string): number {
  try {
    return (
      new Intl.NumberFormat("en", { style: "currency", currency }).resolvedOptions()
        .maximumFractionDigits ?? 2
    );
  } catch {
    return 2;
  }
}

/**
 * The text a person typed ("19.99", "1,000.50", "7") as minor units, or `null` when it is not an amount. Rules:
 * digits and one decimal separator (`.` or `,`); more decimals than the currency has are refused, never rounded
 * (a price must not change silently); a separator followed by exactly three digits is a thousands separator when it is
 * not the separator of the language ("1,000" in English is 1000, "1.000" in Spanish too). No sign, no exponent.
 */
export function toMinorUnits(text: string, decimal: "." | "," = ".", digits = 2): number | null {
  // A Japanese or Chinese keyboard writes full-width digits ("１９.９９"): they are the same amount
  const compact = text.normalize("NFKC").replaceAll(/[\s  ']/g, "");
  if (compact === "" || !/^[\d.,]+$/.test(compact)) return null;
  const last = Math.max(compact.lastIndexOf("."), compact.lastIndexOf(","));
  let whole = compact;
  let fraction = "";
  if (last >= 0) {
    whole = compact.slice(0, last);
    fraction = compact.slice(last + 1);
    const separator = compact.charAt(last);
    // "1,000" with the separator of the other language is a group of thousands, not a fraction
    if (fraction.length === 3 && separator !== decimal && digits < 3) {
      whole += fraction;
      fraction = "";
    }
  }
  whole = whole.replaceAll(/[.,]/g, "");
  if (whole === "" && fraction === "") return null;
  if (!new RegExp(`^\\d{0,${MAX_WHOLE_DIGITS}}$`).test(whole)) return null;
  if (!new RegExp(`^\\d{0,${digits}}$`).test(fraction)) return null;
  return Number(whole || "0") * 10 ** digits + Number(fraction.padEnd(digits, "0") || "0");
}

/** The decimal separator the people of a language type ("." in English, "," in Spanish). */
export function decimalSeparator(locale: string): "." | "," {
  const part = new Intl.NumberFormat(locale)
    .formatToParts(1.1)
    .find((item) => item.type === "decimal");
  return part?.value === "," ? "," : ".";
}

/** Minor units as a plain decimal text for a field ("1999" is "19.99"), with whole-number arithmetic. */
export function fromMinorUnits(minor: number, digits = 2): string {
  const factor = 10 ** digits;
  const whole = Math.floor(minor / factor);
  return digits === 0 ? String(whole) : `${whole}.${String(minor % factor).padStart(digits, "0")}`;
}

/** An amount and the words of its period: "$7 per month". What begins with a slash goes right after it: "$7/月". */
export const withPeriod = (amount: string, words: string): string =>
  words.startsWith("/") ? `${amount}${words}` : `${amount} ${words}`.trimEnd();

/** An amount to show ("$7", "$7.50"): whole amounts lose the cents. Only for the screen; the integer is what counts. */
export function formatMoney(minor: number, currency: string, locale: string): string {
  const digits = minorDigits(currency);
  const whole = minor % 10 ** digits === 0;
  return new Intl.NumberFormat(locale, {
    style: "currency",
    currency,
    minimumFractionDigits: whole ? 0 : digits,
    maximumFractionDigits: digits,
  }).format(minor / 10 ** digits);
}
