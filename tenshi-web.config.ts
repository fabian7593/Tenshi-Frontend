import {
  defaultConfig,
  validateFrontendConfig,
  type FrontendConfig,
} from "./src/lib/frontend-config/schema";

/**
 * Public configuration of the app. The real values come from `tenshi-frontend-config.json` (plus the file of the
 * environment and the `TENSHI_FRONTEND__*` variables): `next.config.ts` resolves them at build and at start and
 * hands them over in TENSHI_FRONTEND_CONFIG. Without it (unit tests) the defaults apply. Never put secrets here.
 */
function resolved(): FrontendConfig {
  const raw = process.env.TENSHI_FRONTEND_CONFIG;
  if (raw === undefined || raw === "") return defaultConfig();
  const result = validateFrontendConfig(JSON.parse(raw) as unknown);
  // next.config.ts already validated it: a failure here is a bug, and it must not fall back to the defaults silently
  if (!result.ok) {
    throw new Error(
      `Invalid tenshi-frontend-config.json: ${result.issues.map((issue) => issue.path).join(", ")}`,
    );
  }
  return result.config;
}

export const frontendConfig: FrontendConfig = resolved();

export const publicConfig = {
  appName: frontendConfig.BRAND.NAME,
  /** Wordmark next to the logo (BRAND.NAME in tenshi-frontend-config.json). */
  brandName: frontendConfig.BRAND.NAME.toUpperCase(),
  /** The logo of the project (`BRAND.LOGO`, a file of `/public`), or null for the diamond. */
  logo: frontendConfig.BRAND.LOGO === "diamond" ? null : frontendConfig.BRAND.LOGO,
  /** Still Tenshi itself: only then the sign-in page speaks about the framework. */
  isTenshi: frontendConfig.BRAND.NAME === "Tenshi",
  defaultLocale: frontendConfig.I18N.DEFAULT_LOCALE,
  locales: frontendConfig.I18N.LOCALES,
  /** Areas of the application (specs/030-roles-and-navigation.md). */
  areas: ["app", "org", "platform", "account"],
} as const;

export type PublicConfig = typeof publicConfig;
