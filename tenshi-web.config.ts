export const publicConfig = {
  appName: "Tenshi Web",
  /** Wordmark next to the logo (brand: change it here, not in the components). */
  brandName: "TENSHI",
  defaultLocale: "en",
  locales: ["en", "es"],
  /** Areas of the application (specs/030-roles-and-navigation.md). */
  areas: ["app", "org", "platform", "account"],
} as const;

export type PublicConfig = typeof publicConfig;
