import { describe, expect, it } from "vitest";
import {
  decimalSeparator,
  formatMoney,
  fromMinorUnits,
  minorDigits,
  toMinorUnits,
  withPeriod,
} from "./money";

describe("withPeriod", () => {
  it("puts the period after the amount, with a space only where the language takes one", () => {
    expect(withPeriod("$7", "per person per month")).toBe("$7 per person per month");
    expect(withPeriod("$7", "/人/月")).toBe("$7/人/月");
    expect(withPeriod("$7", "")).toBe("$7");
  });
});

describe("toMinorUnits", () => {
  it("converts decimals once, with whole-number arithmetic", () => {
    expect(toMinorUnits("19.99")).toBe(1999);
    // Number("19.99") * 100 is 1998.9999999999998: the text conversion must not
    expect(toMinorUnits("0.29")).toBe(29);
    expect(toMinorUnits("1.1")).toBe(110);
    expect(toMinorUnits("7")).toBe(700);
  });

  it("accepts zero", () => {
    expect(toMinorUnits("0")).toBe(0);
    expect(toMinorUnits("１９．９９")).toBe(1999);
    expect(toMinorUnits("0.00")).toBe(0);
    expect(toMinorUnits(".5")).toBe(50);
  });

  it("never rounds: more decimals than the currency has are refused", () => {
    expect(toMinorUnits("19.999")).toBeNull();
    expect(toMinorUnits("1.005")).toBeNull();
  });

  it("handles large amounts and refuses the ones that would lose precision", () => {
    expect(toMinorUnits("999999999.99")).toBe(99_999_999_999);
    expect(toMinorUnits("1000000000")).toBeNull();
  });

  it("reads the separator of the language and a group of thousands of the other one", () => {
    expect(toMinorUnits("19,99", ",")).toBe(1999);
    expect(toMinorUnits("1,000.50")).toBe(100_050);
    expect(toMinorUnits("1,000")).toBe(100_000);
    expect(toMinorUnits("1.000", ",")).toBe(100_000);
  });

  it("handles currencies without minor units", () => {
    expect(toMinorUnits("500", ".", 0)).toBe(500);
    expect(toMinorUnits("500.5", ".", 0)).toBeNull();
  });

  it("refuses what is not an amount", () => {
    for (const text of ["", " ", "abc", "-5", "1e3", "1.2.3x", "$5", "+5"])
      expect(toMinorUnits(text)).toBeNull();
  });
});

describe("fromMinorUnits", () => {
  it("is the inverse of toMinorUnits", () => {
    expect(fromMinorUnits(1999)).toBe("19.99");
    expect(fromMinorUnits(700)).toBe("7.00");
    expect(fromMinorUnits(5)).toBe("0.05");
    expect(fromMinorUnits(500, 0)).toBe("500");
    for (const minor of [0, 1, 99, 100, 1999, 99_999_999_999])
      expect(toMinorUnits(fromMinorUnits(minor))).toBe(minor);
  });
});

describe("currency helpers", () => {
  it("knows the minor digits of a currency", () => {
    expect(minorDigits("USD")).toBe(2);
    expect(minorDigits("JPY")).toBe(0);
    expect(minorDigits("not-a-currency")).toBe(2);
  });

  it("shows whole amounts without cents", () => {
    expect(formatMoney(700, "USD", "en")).toBe("$7");
    expect(formatMoney(750, "USD", "en")).toBe("$7.50");
  });

  it("knows the separator of a language", () => {
    expect(decimalSeparator("en")).toBe(".");
    expect(decimalSeparator("es")).toBe(",");
  });
});
