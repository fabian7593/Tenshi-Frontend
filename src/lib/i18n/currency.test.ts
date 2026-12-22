import { readdirSync, readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { currencyDecimals, currencyName, formatMinorUnits } from "./currency";
import {
  decimalSeparator,
  formatMoney,
  fromMinorUnits,
  toMinorUnits,
} from "@/features/billing/money";
import { formatMinor } from "@/features/metrics/rules";

/** Only the digits and the separator: "$ 35.000,50" is "35000,50". */
const bare = (text: string, locale: string): string =>
  text.replaceAll(decimalSeparator(locale) === "," ? /[^\d,]/g : /[^\d.]/g, "");

describe("the name of the currency of the project", () => {
  it("is said in the language of the person, as a sentence says it, never as a code", () => {
    expect(currencyName("USD", "en")).toBe("US dollars");
    expect(currencyName("USD", "es")).toBe("dólares estadounidenses");
    expect(currencyName("USD", "pt-BR")).toBe("dólares americanos");
    expect(currencyName("USD", "ja")).toBe("米ドル");
    expect(currencyName("USD", "zh-CN")).toBe("美元");
    expect(currencyName("CRC", "es")).toBe("colones costarricenses");
    expect(currencyName("not a currency", "en")).toBe("not a currency");
  });
});

describe("the decimals of a currency", () => {
  it("are the ones of the backend, not the ones of Intl", () => {
    for (const code of ["USD", "CRC", "COP", "IDR", "HUF", "PKR", "cop"])
      expect(currencyDecimals(code), code).toBe(2);
    for (const code of ["JPY", "CLP", "KRW"]) expect(currencyDecimals(code), code).toBe(0);
    for (const code of ["KWD", "IQD", "BHD"]) expect(currencyDecimals(code), code).toBe(3);
    expect(currencyDecimals("ZZZ")).toBe(2);
  });

  it("what is typed, what is stored and what is shown are the same amount", () => {
    // [currency, typed in English, typed in Spanish, stored]
    const cases: [string, string, string, number][] = [
      ["COP", "35000", "35.000", 3_500_000],
      ["COP", "35,000.50", "35.000,50", 3_500_050],
      ["IDR", "99000", "99.000", 9_900_000],
      ["HUF", "175", "175", 17_500],
      ["JPY", "1,500", "1.500", 1500],
      ["KWD", "1.500", "1,500", 1500],
      ["KWD", "1,500", "1.500", 1_500_000],
      ["CRC", "5000", "5.000", 500_000],
      ["USD", "19.99", "19,99", 1999],
    ];
    for (const [currency, english, spanish, stored] of cases) {
      const digits = currencyDecimals(currency);
      for (const [locale, typed] of [
        ["en", english],
        ["es", spanish],
      ] as const) {
        const decimal = decimalSeparator(locale);
        const name = `${typed} ${currency} (${locale})`;
        expect(toMinorUnits(typed, decimal, digits), name).toBe(stored);
        // The field of an amount that exists reads the same amount back
        const field = fromMinorUnits(stored, digits, decimal);
        expect(toMinorUnits(field, decimal, digits), name).toBe(stored);
        for (const shown of [
          formatMoney(stored, currency, locale),
          formatMinor(stored, currency, locale),
        ])
          expect(toMinorUnits(bare(shown, locale), decimal, digits), `${name}: ${shown}`).toBe(
            stored,
          );
      }
    }
  });

  it("writes the cents always or only when there are some", () => {
    expect(formatMinorUnits(700, "USD", "en", "needed")).toBe("$7");
    expect(formatMinorUnits(700, "USD", "en", "always")).toBe("$7.00");
    expect(formatMinorUnits(1, "not a currency", "en", "always")).toBe("1 not a currency");
  });

  it("are asked to nobody else: one file writes amounts of money, and no file asks Intl how many digits it has", () => {
    const files = readdirSync("src", { recursive: true, encoding: "utf8" })
      .map((file) => file.replaceAll("\\", "/"))
      .filter((file) => /\.tsx?$/.test(file) && !/\.test\.tsx?$/.test(file));
    const using = (text: RegExp) =>
      files.filter((file) => text.test(readFileSync(`src/${file}`, "utf8"))).sort();
    expect(using(/resolvedOptions\(\)\s*\.(minimum|maximum)FractionDigits/)).toEqual([]);
    // The field of numbers shows what the person types: it takes the digits from the table too
    expect(using(/style: "currency"/)).toEqual([
      "components/ui/number-field.tsx",
      "lib/i18n/currency.ts",
    ]);
  });
});
