import { readFileSync, readdirSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

/**
 * The paths of the backend that answer with texts in the language of the REQUEST (`textLanguage` in its controllers). A
 * call without `languageHeader()` gets them in the default language, so a person who reads Spanish sees English.
 */
const PATHS = [
  "/webhooks/events",
  "/me/credits/history",
  "/me/credits/prices",
  "/me/credits/packs",
  "/me/usage",
  "/plans",
  "/plan/options",
  "/organization/branding",
  "/uploads/storage",
  "/udc/lists",
  "/udc/options",
  "/audit",
];

/** These read only numbers or codes of the same answer, never its texts. */
const WITHOUT_TEXTS = ["seats.ts", "offered.ts"];

const FEATURES = path.join(process.cwd(), "src", "features");
const files = readdirSync(FEATURES, { recursive: true, encoding: "utf8" })
  .filter((file) => /[\\/]dal[\\/].+\.ts$/.test(file) && !file.endsWith(".test.ts"))
  .filter((file) => !WITHOUT_TEXTS.includes(path.basename(file)))
  .map((file) => ({ file, text: readFileSync(path.join(FEATURES, file), "utf8") }));

/** The code of the call that names [wanted]: from its path to the end of the call. */
const callOf = (text: string, wanted: string): string | null => {
  const at = text.indexOf(`path: "${wanted}"`);
  return at === -1 ? null : text.slice(at, text.indexOf("});", at));
};

describe("the calls whose answer brings texts for people", () => {
  it.each(PATHS)("%s says the language of the page", (wanted) => {
    const calls = files.flatMap(({ file, text }) => {
      const code = callOf(text, wanted);
      return code === null ? [] : [{ file, said: /languageHeader\(\)|accept-language/.test(code) }];
    });
    expect(calls.filter((call) => !call.said).map((call) => call.file)).toEqual([]);
  });
});
