import { describe, expect, it } from "vitest";
import { checkAccent, normalizeAccent } from "@/lib/design/brand";
import en from "./messages/en.json";
import { ACCENT_CHOICES } from "./palette";

describe("the colors offered with one click", () => {
  it.each(ACCENT_CHOICES.map((choice) => [choice.name, choice.value] as const))(
    "%s reads well in both themes, and so does the text on it",
    (_name, value) => {
      const check = checkAccent(value);
      expect(check.themes.map((theme) => [theme.theme, theme.ok])).toEqual([
        ["light", true],
        ["dark", true],
      ]);
      expect(check.onAccent.ok).toBe(true);
      // The form compares the chosen color with these as they are
      expect(normalizeAccent(value)).toBe(value);
    },
  );

  it("each one has a name to read", () => {
    expect(Object.keys(en.branding.color.names).sort()).toEqual(
      ACCENT_CHOICES.map((choice) => choice.name).sort(),
    );
  });
});
