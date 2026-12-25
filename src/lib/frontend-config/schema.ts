import { z } from "zod";
import { LANGUAGES } from "../i18n/languages";
import { taglineSchema } from "./tagline";
import { legalProblem, legalSchema } from "./legal";
import { paymentsSchema } from "./payments";
import { landingProblem, landingSchema } from "./landing";

/**
 * `tenshi-frontend-config.json` (specs/090-configuration-and-templates.md, section 1).
 *
 * Pure module: it reads no file and no process. The JSON Schema for editors is generated from this same schema
 * (`npm run tf -- config schema`). The file never holds secrets: part of it reaches the browser.
 */

export const TEMPLATES = ["neon", "halo", "ink", "custom"] as const;
export const RADII = ["none", "sm", "md", "lg", "full"] as const;
export const DENSITIES = ["compact", "comfortable"] as const;
export const THEME_MODES = ["system", "light", "dark"] as const;
export const MOBILE_NAVIGATIONS = ["tabs", "drawer"] as const;
export const SANS_FONTS = ["inter"] as const;
export const DISPLAY_FONTS = ["unbounded", "inter"] as const;
export const FEATURE_NAMES = [
  "REGISTRATION",
  "PASSWORD_RECOVERY",
  "TWO_FACTOR",
  "SOCIAL_SIGN_IN",
  "NEWS_PREFERENCES",
] as const;
export const SAAS_SHAPES = ["auto", "personal", "team"] as const;
export const PAGE_FEATURE_NAMES = ["SESSIONS_PAGE", "PRIVACY_PAGE"] as const;

const color = z
  .string()
  .regex(/^#(?:[0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/, "must be a hex color like #38bdf8")
  .describe("Hex color");
const onAccent = z
  .union([z.literal("auto"), color])
  .describe('"auto" picks black or white by WCAG contrast; a hex color forces it');

/** Tokens a project may replace one by one, per theme. Keys are UPPER_SNAKE_CASE like the rest of the file. */
const themeColors = z
  .object({
    ACCENT: color.optional(),
    ACCENT_2: color.optional(),
    ON_ACCENT: onAccent.optional(),
    BACKGROUND: color.optional(),
    SURFACE: color.optional(),
    TEXT: color.optional(),
    MUTED: color.optional(),
    BORDER: color.optional(),
    SIDEBAR: color.optional(),
  })
  .strict();

const feature = z.union([z.literal("auto"), z.boolean()]);
const pageFeature = z.boolean();

export { LEGAL_SOURCES } from "./legal";

const offByDefault = z.boolean().default(false);

export const frontendConfigSchema = z
  .object({
    $schema: z.string().optional(),
    BRAND: z
      .object({
        NAME: z.string().trim().min(1).max(60).default("Tenshi"),
        LOGO: z
          .string()
          .regex(/^(diamond|\/[A-Za-z0-9._/-]+)$/, 'must be "diamond" or a path in /public')
          .default("diamond"),
        TAGLINE: taglineSchema,
        TEMPLATE: z.enum(TEMPLATES).default("neon"),
        COLORS: z
          .object({ DARK: themeColors.default({}), LIGHT: themeColors.default({}) })
          .strict()
          .default({ DARK: {}, LIGHT: {} }),
        RADIUS: z.enum(RADII).optional(),
        DENSITY: z.enum(DENSITIES).optional(),
        FONTS: z
          .object({
            SANS: z.enum(SANS_FONTS).default("inter"),
            DISPLAY: z.enum(DISPLAY_FONTS).default("unbounded"),
          })
          .strict()
          .default({ SANS: "inter", DISPLAY: "unbounded" }),
      })
      .strict()
      .default({
        NAME: "Tenshi",
        LOGO: "diamond",
        TEMPLATE: "neon",
        COLORS: { DARK: {}, LIGHT: {} },
        FONTS: { SANS: "inter", DISPLAY: "unbounded" },
      }),
    THEME: z
      .object({
        MODE: z.enum(THEME_MODES).default("system"),
        USER_CAN_CHANGE: z.boolean().default(true),
      })
      .strict()
      .default({ MODE: "system", USER_CAN_CHANGE: true }),
    LAYOUT: z
      .object({
        MOBILE_NAVIGATION: z.enum(MOBILE_NAVIGATIONS).default("tabs"),
        SIDEBAR: z
          .object({
            COLLAPSIBLE: z.boolean().default(true),
            START_COLLAPSED: z.boolean().default(false),
          })
          .strict()
          .default({ COLLAPSIBLE: true, START_COLLAPSED: false }),
        BREADCRUMB: z.boolean().default(true),
        COMMAND_PALETTE: z.boolean().default(true),
        LANGUAGE_SWITCHER: z.boolean().default(true),
        // Which extras sit in the top bar; out of it they still work (the menu, the account menu, Preferences)
        TOPBAR: z
          .object({ SEARCH: offByDefault, THEME: offByDefault, LANGUAGE: offByDefault })
          .strict()
          .default({ SEARCH: false, THEME: false, LANGUAGE: false }),
      })
      .strict()
      .default({
        MOBILE_NAVIGATION: "tabs",
        SIDEBAR: { COLLAPSIBLE: true, START_COLLAPSED: false },
        BREADCRUMB: true,
        COMMAND_PALETTE: true,
        LANGUAGE_SWITCHER: true,
        TOPBAR: { SEARCH: false, THEME: false, LANGUAGE: false },
      }),
    FEATURES: z
      .object({
        REGISTRATION: feature.default("auto"),
        PASSWORD_RECOVERY: feature.default("auto"),
        TWO_FACTOR: feature.default("auto"),
        SOCIAL_SIGN_IN: feature.default("auto"),
        NEWS_PREFERENCES: feature.default("auto"),
        SESSIONS_PAGE: pageFeature.default(true),
        PRIVACY_PAGE: pageFeature.default(true),
      })
      .strict()
      .default({
        REGISTRATION: "auto",
        PASSWORD_RECOVERY: "auto",
        TWO_FACTOR: "auto",
        SOCIAL_SIGN_IN: "auto",
        NEWS_PREFERENCES: "auto",
        SESSIONS_PAGE: true,
        PRIVACY_PAGE: true,
      }),
    SAAS: z
      .object({
        SHAPE: z
          .enum(SAAS_SHAPES)
          .default("auto")
          .describe(
            'The kind of SaaS this web is for. "auto" follows the backend (`saas.shape` of GET /app/capabilities); "personal" or "team" only fill the gap when the backend does not say, and the backend always wins',
          ),
      })
      .strict()
      .default({ SHAPE: "auto" }),
    LEGAL: legalSchema,
    PAYMENTS: paymentsSchema,
    LANDING: landingSchema,
    I18N: z
      .object({
        DEFAULT_LOCALE: z
          .enum(LANGUAGES)
          .default("en")
          .describe("The language when the person, their browser and their account ask for none"),
        LOCALES: z
          .array(z.enum(LANGUAGES))
          .min(1)
          .default([...LANGUAGES])
          .describe(
            "The languages of the web, in the order the pickers show them. With only one there is no language picker",
          ),
      })
      .strict()
      .default({ DEFAULT_LOCALE: "en", LOCALES: [...LANGUAGES] }),
  })
  .strict();

export type FrontendConfig = z.output<typeof frontendConfigSchema>;
export type FrontendConfigInput = z.input<typeof frontendConfigSchema>;

export interface ConfigIssue {
  path: string;
  problem: string;
}

export type FrontendConfigResult =
  | { ok: true; config: FrontendConfig; warnings: ConfigIssue[] }
  | { ok: false; issues: ConfigIssue[] };

/** The default configuration: every key with its value. */
export const defaultConfig = (): FrontendConfig => frontendConfigSchema.parse({});

type Json = Record<string, unknown>;
const isObject = (value: unknown): value is Json =>
  typeof value === "object" && value !== null && !Array.isArray(value);

/** Deep merge: objects merge key by key, everything else (arrays included) is replaced by `over`. */
export function mergeConfig(base: unknown, over: unknown): unknown {
  if (!isObject(base) || !isObject(over)) return over === undefined ? base : over;
  const result: Json = { ...base };
  for (const [key, value] of Object.entries(over)) {
    result[key] = key in base ? mergeConfig(base[key], value) : value;
  }
  return result;
}

const OVERRIDE_PREFIX = "TENSHI_FRONTEND__";

function coerce(raw: string): unknown {
  const text = raw.trim();
  if (text === "true") return true;
  if (text === "false") return false;
  if (text.startsWith("[") || text.startsWith("{")) {
    try {
      return JSON.parse(text) as unknown;
    } catch {
      return text;
    }
  }
  return text;
}

/** `TENSHI_FRONTEND__LAYOUT__MOBILE_NAVIGATION=drawer` -> `{ LAYOUT: { MOBILE_NAVIGATION: "drawer" } }`. */
export function overridesFromEnv(env: Readonly<Record<string, string | undefined>>): Json {
  const result: Json = {};
  for (const [name, raw] of Object.entries(env)) {
    if (!name.startsWith(OVERRIDE_PREFIX) || raw === undefined || raw.trim() === "") continue;
    const path = name.slice(OVERRIDE_PREFIX.length).split("__").filter(Boolean);
    if (path.length === 0) continue;
    let cursor = result;
    path.slice(0, -1).forEach((part) => {
      const next = cursor[part];
      cursor = isObject(next) ? next : (cursor[part] = {} as Json);
    });
    cursor[path[path.length - 1] as string] = coerce(raw);
  }
  return result;
}

const SECRET_KEY = /(SECRET|PASSWORD|PASSWD|TOKEN|API[_-]?KEY|PRIVATE[_-]?KEY|SESSION[_-]?KEYS?)/i;
const SECRET_VALUE = [
  /^sk[-_][A-Za-z0-9_-]{16,}$/,
  /^ghp_[A-Za-z0-9]{20,}$/,
  /^xox[abp]-[A-Za-z0-9-]{10,}$/,
  /^v\d+:[A-Za-z0-9+/_-]{40,}={0,2}$/,
  /-----BEGIN [A-Z ]*PRIVATE KEY-----/,
  /^eyJ[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{5,}$/,
];

/** Paths whose key name or value looks like a secret. The value is never returned. */
export function findSecretLooking(value: unknown, path = ""): string[] {
  if (Array.isArray(value)) {
    return value.flatMap((item, index) => findSecretLooking(item, `${path}[${index}]`));
  }
  if (isObject(value)) {
    return Object.entries(value).flatMap(([key, item]) => {
      const here = path === "" ? key : `${path}.${key}`;
      // FEATURES.PASSWORD_RECOVERY is a switch ("auto", true, false), not a password
      const own =
        SECRET_KEY.test(key) &&
        key !== "PASSWORD_RECOVERY" &&
        typeof item === "string" &&
        item !== ""
          ? [here]
          : [];
      return [...own, ...findSecretLooking(item, here)];
    });
  }
  if (typeof value === "string" && SECRET_VALUE.some((pattern) => pattern.test(value))) {
    return [path];
  }
  return [];
}

/** Validates an already merged object. Secrets are refused; the reasons carry paths, never values. */
export function validateFrontendConfig(raw: unknown): FrontendConfigResult {
  const secrets = findSecretLooking(raw);
  if (secrets.length > 0) {
    return {
      ok: false,
      issues: secrets.map((path) => ({
        path,
        problem:
          "looks like a secret; secrets belong in the environment (.env.local), never in this file",
      })),
    };
  }
  const parsed = frontendConfigSchema.safeParse(raw);
  if (!parsed.success) {
    return {
      ok: false,
      issues: parsed.error.issues.map((issue) => ({
        path: issue.path.join(".") || "(file)",
        problem: issue.message,
      })),
    };
  }
  const warnings: ConfigIssue[] = [];
  const { LEGAL, LANDING, I18N } = parsed.data;
  const problem =
    legalProblem(LEGAL) ??
    landingProblem(LANDING) ??
    (I18N.LOCALES.includes(I18N.DEFAULT_LOCALE)
      ? null
      : { path: "I18N.DEFAULT_LOCALE", problem: "must be one of I18N.LOCALES" });
  if (problem !== null) return { ok: false, issues: [problem] };
  if (!parsed.data.THEME.USER_CAN_CHANGE && parsed.data.THEME.MODE === "system") {
    warnings.push({
      path: "THEME",
      problem:
        'USER_CAN_CHANGE is false and MODE is "system": the device decides and nobody can change it',
    });
  }
  return { ok: true, config: parsed.data, warnings };
}

/** Defaults, then the file, then the environment file, then `TENSHI_FRONTEND__*` variables. */
export function resolveFrontendConfig(
  layers: readonly unknown[],
  env: Readonly<Record<string, string | undefined>> = {},
): FrontendConfigResult {
  const merged = [...layers, overridesFromEnv(env)].reduce<unknown>(
    (base, layer) => (layer === undefined || layer === null ? base : mergeConfig(base, layer)),
    {},
  );
  return validateFrontendConfig(merged);
}

/** The JSON Schema for editors, generated from the same zod schema. */
export function frontendConfigJsonSchema(): unknown {
  return z.toJSONSchema(frontendConfigSchema, { io: "input" });
}
