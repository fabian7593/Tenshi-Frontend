import { describe, expect, it } from "vitest";
import { defaultConfig } from "../frontend-config/schema";
import {
  capabilitiesWireSchema,
  capabilityWarnings,
  resolveBilling,
  asksForNews,
  resolveFeatures,
  resolveLocales,
  resolveTimeZone,
} from "./index";

const features = defaultConfig().FEATURES;
const all = capabilitiesWireSchema.parse({
  registration: true,
  password_recovery: true,
  two_factor: true,
  oauth_providers: ["github", "google"],
  news_emails: true,
  languages: ["en", "es", "pt-BR", "zh-CN", "ja"],
});

describe("resolveLocales", () => {
  const mine = ["en", "es", "pt-BR", "ja"] as const;

  it("offers the languages of the project that the backend also speaks, in the order of the project", () => {
    expect(resolveLocales(mine, { languages: ["ja", "en", "fr"] })).toEqual(["en", "ja"]);
    // A backend that writes the codes another way
    expect(resolveLocales(mine, { languages: ["pt", "es-419"] })).toEqual(["es", "pt-BR"]);
  });

  it("offers all of the project when the backend did not say, or they have none in common", () => {
    expect(resolveLocales(mine, null)).toEqual(mine);
    expect(resolveLocales(mine, {})).toEqual(mine);
    expect(resolveLocales(mine, { languages: ["fr"] })).toEqual(mine);
  });
});

describe("resolveTimeZone", () => {
  const parse = (billing: unknown) => capabilitiesWireSchema.parse({ billing });

  it("is the one of the billing of the backend, so a day is the same day on every screen", () => {
    expect(resolveTimeZone(parse({ timezone: "America/Costa_Rica" }))).toBe("America/Costa_Rica");
  });

  it("is also known without billing", () => {
    const off = capabilitiesWireSchema.parse({ timezone: "America/Bogota", billing: null });
    expect(resolveTimeZone(off)).toBe("America/Bogota");
  });

  it("is unknown without billing in an older backend, with a name that is no time zone, or with no answer", () => {
    expect(resolveTimeZone(parse(null))).toBeUndefined();
    expect(resolveTimeZone(parse({ timezone: "Mars/Olympus" }))).toBeUndefined();
    expect(resolveTimeZone(null)).toBeUndefined();
  });
});

describe("resolveBilling", () => {
  const parse = (billing: unknown) => capabilitiesWireSchema.parse({ billing });

  it("is off only when the backend says billing is null", () => {
    expect(resolveBilling(parse(null)).available).toBe(false);
    expect(resolveBilling(parse({ trial_payment_method: "start" }))).toEqual({
      available: true,
      currency: "USD",
      trialPaymentMethod: "start",
      renewalNoticeDays: 7,
      cancelReasons: [],
      proofMaxBytes: null,
      proofTypes: null,
      paymentMethods: false,
      wallets: [],
    });
  });

  it("reads whether methods can be saved and which wallets the card element offers (2.1x)", () => {
    const flags = resolveBilling(
      parse({ payment_methods: true, wallets: ["apple_pay", "google_pay"] }),
    );
    expect(flags.paymentMethods).toBe(true);
    expect(flags.wallets).toEqual(["apple_pay", "google_pay"]);
  });

  it("takes billing as present, with the card at the end, when the backend did not say", () => {
    const unknown = {
      available: true,
      currency: "USD",
      trialPaymentMethod: "end",
      renewalNoticeDays: 7,
      cancelReasons: [],
      proofMaxBytes: null,
      proofTypes: null,
      paymentMethods: false,
      wallets: [],
    };
    expect(resolveBilling(null)).toEqual(unknown);
    expect(resolveBilling(parse(undefined))).toEqual(unknown);
    expect(resolveBilling(parse({}))).toEqual(unknown);
  });

  it("reads the one currency of the project (`billing.currency`); a code that is not one is refused", () => {
    expect(resolveBilling(parse({ currency: "CRC" })).currency).toBe("CRC");
    expect(capabilitiesWireSchema.safeParse({ billing: { currency: "dollars" } }).success).toBe(
      false,
    );
  });

  it("reads the days before the end of a period when whoever pays by hand is told", () => {
    expect(resolveBilling(parse({ renewal_notice_days: 3 })).renewalNoticeDays).toBe(3);
    expect(resolveBilling(parse({ renewal_notice_days: 0 })).renewalNoticeDays).toBe(0);
  });

  it("reads the limits of a receipt (`billing.proof_max_bytes`, `billing.proof_types`)", () => {
    const flags = resolveBilling(
      parse({ proof_max_bytes: 2097152, proof_types: ["image/png", "application/pdf"] }),
    );
    expect(flags.proofMaxBytes).toBe(2097152);
    expect(flags.proofTypes).toEqual(["image/png", "application/pdf"]);
  });

  it("reads the reasons the cancel form offers (`billing.cancel_reasons`), none when the backend says none", () => {
    const reasons = ["too_expensive", "other"];
    expect(resolveBilling(parse({ cancel_reasons: reasons })).cancelReasons).toEqual(reasons);
    expect(resolveBilling(parse({ cancel_reasons: null })).cancelReasons).toEqual([]);
    expect(resolveBilling(parse({})).cancelReasons).toEqual([]);
  });
});

describe("resolveFeatures", () => {
  it("shows what the backend offers when the configuration follows it", () => {
    const flags = resolveFeatures(features, all, ["github"]);
    expect(flags).toMatchObject({
      REGISTRATION: true,
      PASSWORD_RECOVERY: true,
      TWO_FACTOR: true,
      SOCIAL_SIGN_IN: true,
      NEWS_PREFERENCES: true,
      oauthProviders: ["github"],
    });
  });

  it("hides what the backend does not offer, even when the configuration says true", () => {
    const flags = resolveFeatures(
      { ...features, REGISTRATION: true, TWO_FACTOR: true },
      { ...all, registration: false, two_factor: false, oauth_providers: [] },
      ["github"],
    );
    expect(flags.REGISTRATION).toBe(false);
    expect(flags.TWO_FACTOR).toBe(false);
    expect(flags.SOCIAL_SIGN_IN).toBe(false);
    expect(flags.oauthProviders).toEqual([]);
  });

  it("hides what the configuration turns off, even when the backend offers it", () => {
    const flags = resolveFeatures(
      { ...features, REGISTRATION: false, SESSIONS_PAGE: false, SOCIAL_SIGN_IN: false },
      all,
      ["github"],
    );
    expect(flags.REGISTRATION).toBe(false);
    expect(flags.SESSIONS_PAGE).toBe(false);
    expect(flags.oauthProviders).toEqual([]);
  });

  it("shows every provider of the backend when there is no list, also one the project registered", () => {
    const flags = resolveFeatures(features, {
      ...all,
      oauth_providers: ["google", "keycloak", "Bad Name", "link", "google"],
    });
    expect(flags.oauthProviders).toEqual(["google", "keycloak"]);
    expect(flags.SOCIAL_SIGN_IN).toBe(true);
  });

  it("without an answer from the backend the configuration decides", () => {
    const flags = resolveFeatures(features, null, ["github"]);
    expect(flags.REGISTRATION).toBe(true);
    expect(flags.oauthProviders).toEqual(["github"]);
    expect(resolveFeatures(features, null).SOCIAL_SIGN_IN).toBe(false);
    expect(resolveFeatures({ ...features, PASSWORD_RECOVERY: false }, null).PASSWORD_RECOVERY).toBe(
      false,
    );
  });

  it("keeps only the providers both sides know", () => {
    expect(
      resolveFeatures(features, { ...all, oauth_providers: ["google"] }, ["github", "google"])
        .oauthProviders,
    ).toEqual(["google"]);
  });
});

describe("asksForNews", () => {
  it("asks only when the backend does and the switch to change it later is shown", () => {
    expect(asksForNews({ newsletter: true }, { NEWS_PREFERENCES: true })).toBe(true);
    expect(asksForNews({ newsletter: true }, { NEWS_PREFERENCES: false })).toBe(false);
    expect(asksForNews({ newsletter: false }, { NEWS_PREFERENCES: true })).toBe(false);
    expect(asksForNews({}, { NEWS_PREFERENCES: true })).toBe(false);
    expect(asksForNews(null, { NEWS_PREFERENCES: true })).toBe(false);
  });
});

describe("capabilityWarnings", () => {
  const config = defaultConfig();

  it("is quiet when the configuration follows the backend", () => {
    expect(capabilityWarnings(config, { ...all, registration: false })).toEqual([]);
  });

  it("warns about each feature forced on that the backend lacks, and about languages", () => {
    const warnings = capabilityWarnings(
      {
        ...config,
        FEATURES: { ...config.FEATURES, REGISTRATION: true, SOCIAL_SIGN_IN: true },
        I18N: { DEFAULT_LOCALE: "en", LOCALES: ["en", "es"] },
      },
      { registration: false, oauth_providers: [], languages: ["en"] },
    );
    expect(warnings.map((warning) => warning.path)).toEqual([
      "FEATURES.REGISTRATION",
      "FEATURES.SOCIAL_SIGN_IN",
      "I18N.LOCALES",
    ]);
  });

  it("does not warn about what the backend did not say", () => {
    expect(
      capabilityWarnings({ ...config, FEATURES: { ...config.FEATURES, TWO_FACTOR: true } }, {}),
    ).toEqual([]);
  });
});

describe("resolveSaas", () => {
  it("follows the backend, then the setting, then the mode of the tenancy", async () => {
    const { resolveSaas } = await import("./index");
    expect(resolveSaas("auto", null).shape).toBe("personal");
    expect(resolveSaas("team", null)).toMatchObject({ shape: "team", companies: true });
    expect(resolveSaas("auto", { tenancy: "multi" }).shape).toBe("team");
    const offered = resolveSaas("personal", {
      saas: { shape: "team", users_can_create_organizations: false, max_owned_organizations: 3 },
    });
    expect(offered).toMatchObject({
      shape: "team",
      usersCanCreateCompanies: false,
      maxOwnedCompanies: 3,
      seats: false,
    });
  });

  it("reads company branding and client spaces, off and per parent when the backend says nothing", async () => {
    const { resolveSaas } = await import("./index");
    expect(resolveSaas("team", null)).toMatchObject({
      branding: "off",
      subAccounts: false,
      subAccountBilling: "parent",
    });
    expect(
      resolveSaas("team", {
        saas: {
          shape: "agency",
          org_branding: "white_label",
          sub_accounts: true,
          sub_account_billing: "each",
        },
      }),
    ).toMatchObject({ branding: "white_label", subAccounts: true, subAccountBilling: "each" });
    expect(resolveSaas("team", { saas: { shape: "team", org_branding: "basic" } }).branding).toBe(
      "basic",
    );
  });

  it("reads what the platform may do as support, and is off when the backend says nothing", async () => {
    const { resolveSaas } = await import("./index");
    expect(resolveSaas("team", null).supportAccess).toBe("off");
    expect(resolveSaas("team", { saas: { shape: "team" } }).supportAccess).toBe("off");
    for (const access of ["off", "read", "write"] as const)
      expect(
        resolveSaas("team", { saas: { shape: "team", support_access: access } }).supportAccess,
      ).toBe(access);
  });

  it("reads how long a support visit lasts, and uses the backend default when it says nothing", async () => {
    const { resolveSaas } = await import("./index");
    expect(resolveSaas("team", null).supportMinutes).toBe(60);
    expect(
      resolveSaas("team", { saas: { shape: "team", support_session_minutes: 15 } }).supportMinutes,
    ).toBe(15);
  });
});
