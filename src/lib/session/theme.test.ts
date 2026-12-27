import { describe, expect, it } from "vitest";
import { shownTheme, shownThemeOf } from "./theme";

const light = { MODE: "light", USER_CAN_CHANGE: true } as const;

describe("the theme that is shown", () => {
  it("is the one the person saved, also when it is the one of the system", () => {
    expect(shownTheme("dark", light)).toBe("dark");
    expect(shownTheme("system", light)).toBe("system");
  });

  it("is the one of the app without a choice, or with one that does not exist", () => {
    expect(shownTheme(undefined, light)).toBe("light");
    expect(shownTheme("purple", light)).toBe("light");
    // The default of Tenshi
    expect(shownTheme(undefined)).toBe("system");
  });

  it("is always the one of the app when people may not change it", () => {
    expect(shownTheme("dark", { MODE: "light", USER_CAN_CHANGE: false })).toBe("light");
  });

  it("follows the account on a browser with no choice; its “system” does not hide the one of the app", () => {
    expect(shownThemeOf(undefined, "dark", light)).toBe("dark");
    expect(shownThemeOf(undefined, "system", light)).toBe("light");
    expect(shownThemeOf("system", "system", light)).toBe("system");
    expect(shownThemeOf("light", "dark", light)).toBe("light");
  });
});
