import { describe, expect, it } from "vitest";
import {
  defaultConfig,
  findSecretLooking,
  frontendConfigJsonSchema,
  mergeConfig,
  overridesFromEnv,
  resolveFrontendConfig,
  validateFrontendConfig,
} from "./schema";

describe("frontend configuration", () => {
  it("has a default for every key", () => {
    const config = defaultConfig();
    expect(config.BRAND.TEMPLATE).toBe("neon");
    expect(config.LAYOUT.MOBILE_NAVIGATION).toBe("tabs");
    expect(config.THEME).toEqual({ MODE: "system", USER_CAN_CHANGE: true });
    expect(config.FEATURES.REGISTRATION).toBe("auto");
  });

  it("merges layers: the later file wins key by key", () => {
    const result = resolveFrontendConfig([
      { BRAND: { NAME: "Acme", TEMPLATE: "halo" } },
      { BRAND: { NAME: "Acme Staging" }, LAYOUT: { MOBILE_NAVIGATION: "drawer" } },
    ]);
    expect(result.ok && result.config.BRAND.NAME).toBe("Acme Staging");
    expect(result.ok && result.config.BRAND.TEMPLATE).toBe("halo");
    expect(result.ok && result.config.LAYOUT.MOBILE_NAVIGATION).toBe("drawer");
  });

  it("overrides one key from the environment", () => {
    const env = {
      TENSHI_FRONTEND__LAYOUT__MOBILE_NAVIGATION: "drawer",
      TENSHI_FRONTEND__THEME__USER_CAN_CHANGE: "false",
      TENSHI_FRONTEND__I18N__LOCALES: '["es"]',
      TENSHI_FRONTEND__I18N__DEFAULT_LOCALE: "es",
      OTHER: "x",
    };
    expect(overridesFromEnv(env)).toEqual({
      LAYOUT: { MOBILE_NAVIGATION: "drawer" },
      THEME: { USER_CAN_CHANGE: false },
      I18N: { LOCALES: ["es"], DEFAULT_LOCALE: "es" },
    });
    const result = resolveFrontendConfig([{}], env);
    expect(result.ok && result.config.I18N.LOCALES).toEqual(["es"]);
  });

  it("refuses unknown keys, bad values and a default language that is not offered", () => {
    expect(resolveFrontendConfig([{ NOPE: 1 }]).ok).toBe(false);
    expect(resolveFrontendConfig([{ BRAND: { TEMPLATE: "rainbow" } }]).ok).toBe(false);
    expect(resolveFrontendConfig([{ BRAND: { COLORS: { DARK: { ACCENT: "blue" } } } }]).ok).toBe(
      false,
    );
    const result = resolveFrontendConfig([{ I18N: { DEFAULT_LOCALE: "es", LOCALES: ["en"] } }]);
    expect(result.ok).toBe(false);
  });

  it("takes the legal pages from a file by default, and a link only with an https address", () => {
    const base = resolveFrontendConfig([{}]);
    expect(base.ok && base.config.LEGAL.TERMS).toEqual({ SOURCE: "file", URL: "" });
    const linked = resolveFrontendConfig([
      { LEGAL: { PRIVACY: { SOURCE: "link", URL: "https://example.com/privacy" } } },
    ]);
    expect(linked.ok && linked.config.LEGAL.PRIVACY.URL).toBe("https://example.com/privacy");
    for (const URL of ["http://example.com/p", "javascript:alert(1)", "", "not a url"]) {
      expect(resolveFrontendConfig([{ LEGAL: { TERMS: { SOURCE: "link", URL } } }]).ok).toBe(false);
    }
  });

  it("refuses values that look like secrets without echoing them", () => {
    const value = `v1:${"A".repeat(43)}=`;
    const result = resolveFrontendConfig([{ BRAND: { NAME: value } }]);
    expect(result.ok).toBe(false);
    expect(JSON.stringify(result)).not.toContain("AAAA");
    expect(findSecretLooking({ API_KEY: "abc" })).toEqual(["API_KEY"]);
    expect(findSecretLooking({ BRAND: { NAME: "Acme" } })).toEqual([]);
  });

  it("warns when the theme is fixed to the device", () => {
    const result = resolveFrontendConfig([{ THEME: { USER_CAN_CHANGE: false } }]);
    expect(result.ok && result.warnings.length).toBe(1);
  });

  it("generates the JSON Schema from the same schema", () => {
    const schema = frontendConfigJsonSchema() as { properties: Record<string, unknown> };
    expect(Object.keys(schema.properties)).toEqual(
      expect.arrayContaining(["BRAND", "THEME", "LAYOUT", "FEATURES", "I18N"]),
    );
  });

  it("a resolved configuration validates again (next.config hands it to the app as JSON)", () => {
    const resolved = resolveFrontendConfig([{ BRAND: { TEMPLATE: "ink" } }]);
    expect(resolved.ok).toBe(true);
    if (!resolved.ok) return;
    const again = validateFrontendConfig(JSON.parse(JSON.stringify(resolved.config)));
    expect(again.ok).toBe(true);
    // PASSWORD_RECOVERY is a switch, not a password
    expect(findSecretLooking({ FEATURES: { PASSWORD_RECOVERY: "auto" } })).toEqual([]);
    expect(findSecretLooking({ PASSWORD: "x" })).toEqual(["PASSWORD"]);
  });

  it("mergeConfig replaces arrays", () => {
    expect(mergeConfig({ A: [1, 2], B: { C: 1 } }, { A: [3], B: { D: 2 } })).toEqual({
      A: [3],
      B: { C: 1, D: 2 },
    });
  });
});
