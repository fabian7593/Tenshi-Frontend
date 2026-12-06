import { describe, expect, it } from "vitest";
import { OAUTH_ERROR_CODES } from "@/lib/config/oauth";
import en from "./messages/en.json";
import es from "./messages/es.json";

describe("the texts of the errors of a social sign-in", () => {
  it("exist in English and Spanish for every code of the closed list and for the generic one", () => {
    for (const messages of [en, es]) {
      const texts = messages.auth.oauthErrors as Record<string, string>;
      for (const code of [...OAUTH_ERROR_CODES, "generic"]) expect(texts[code], code).toBeTruthy();
    }
  });
});
