import { randomBytes } from "node:crypto";
import { capabilitiesWireSchema, type Capabilities } from "../../src/lib/capabilities";
import { LANDING_TYPES } from "../../src/lib/frontend-config/landing";
import {
  MOBILE_NAVIGATIONS,
  TEMPLATES,
  THEME_MODES,
  validateFrontendConfig,
  type FrontendConfigInput,
} from "../../src/lib/frontend-config/schema";
import { parseArgs, stringFlag, type ParsedArgs } from "./args";
import { apiKeyHeader, checkBackend, runConfig } from "./config";
import type { CliIo } from "./io";
import { isLandingType, writeLandingWords } from "./landing";

const CONFIG_FILE = "tenshi-frontend-config.json";
const ENV_FILE = ".env.local";
const FEATURE_KEYS = [
  "REGISTRATION",
  "PASSWORD_RECOVERY",
  "TWO_FACTOR",
  "SOCIAL_SIGN_IN",
  "NEWS_PREFERENCES",
  "SESSIONS_PAGE",
  "PRIVACY_PAGE",
] as const;

/** What the person answers (section 5 of specs/090). Every answer is optional: the config has a default for each. */
export interface Answers {
  name?: string;
  tagline?: string;
  backend?: string;
  origin?: string;
  template?: string;
  accent?: string;
  mobileNavigation?: string;
  breadcrumb?: boolean;
  commandPalette?: boolean;
  themeMode?: string;
  userCanChangeTheme?: boolean;
  languageSwitcher?: boolean;
  hide?: string[];
  locales?: string[];
  defaultLocale?: string;
  /** The kind of public page, or "none": the address of the app goes to the sign-in. */
  landing?: string;
}

const SECRETISH = /(key|secret|token|password)/i;

const bool = (value: unknown): boolean | undefined =>
  value === true || value === "true"
    ? true
    : value === false || value === "false"
      ? false
      : undefined;
const list = (value: unknown): string[] | undefined =>
  Array.isArray(value)
    ? value.map(String)
    : typeof value === "string"
      ? value
          .split(",")
          .map((item) => item.trim())
          .filter(Boolean)
      : undefined;
const text = (value: unknown): string | undefined =>
  typeof value === "string" && value.trim() !== "" ? value.trim() : undefined;

/** Answers from the file and the flags (flags win). A file with a secret-looking key is refused. */
export function readAnswers(args: ParsedArgs, io: CliIo): Answers | string {
  let fileValues: Record<string, unknown> = {};
  const file = stringFlag(args, "answers");
  if (file !== undefined) {
    const content = io.files.read(io.files.join(io.cwd, file));
    if (content === null) return `The answers file ${file} does not exist.`;
    try {
      fileValues = JSON.parse(content.replace(/^﻿/, "")) as Record<string, unknown>;
    } catch {
      return `The answers file ${file} is not valid JSON.`;
    }
    const secret = Object.keys(fileValues).find((key) => SECRETISH.test(key));
    if (secret !== undefined) {
      return `The answers file must not hold secrets (${secret}). Give the API key with --api-key-stdin or in the environment.`;
    }
  }
  const pick = (key: string, flag = key): unknown => args.flags[flag] ?? fileValues[key];
  const answers: Answers = {};
  const set = <K extends keyof Answers>(key: K, value: Answers[K]) => {
    if (value !== undefined) answers[key] = value;
  };
  set("name", text(pick("name")));
  set("tagline", text(pick("tagline")));
  set("backend", text(pick("backend")));
  set("origin", text(pick("origin")));
  set("template", text(pick("template")));
  set("accent", text(pick("accent")));
  set("mobileNavigation", text(pick("mobileNavigation", "mobile-navigation")));
  set("breadcrumb", bool(pick("breadcrumb")));
  set("commandPalette", bool(pick("commandPalette", "command-palette")));
  set("themeMode", text(pick("themeMode", "theme-mode")));
  set("userCanChangeTheme", bool(pick("userCanChangeTheme", "user-can-change-theme")));
  set("languageSwitcher", bool(pick("languageSwitcher", "language-switcher")));
  set("hide", list(pick("hide")));
  set("locales", list(pick("locales")));
  set("defaultLocale", text(pick("defaultLocale", "default-locale")));
  set("landing", text(pick("landing")));
  return answers;
}

/** The questions for what was not answered. Enter keeps the default. */
async function askMissing(
  answers: Answers,
  io: CliIo,
  offered: Capabilities | null,
): Promise<Answers> {
  const ask = io.ask;
  if (ask === undefined) return answers;
  const result = { ...answers };
  const choose = async (question: string, current: string | undefined, fallback: string) =>
    current ?? ((await ask(`${question} [${fallback}]: `)).trim() || fallback);
  const yes = async (question: string, current: boolean | undefined, fallback: boolean) => {
    if (current !== undefined) return current;
    const reply = (await ask(`${question} (y/n) [${fallback ? "y" : "n"}]: `)).trim().toLowerCase();
    return reply === "" ? fallback : reply.startsWith("y");
  };
  result.name = await choose("Name of the project", result.name, "Tenshi");
  result.tagline ??=
    (await ask("One sentence for the sign-in page (Enter for none): ")).trim() || undefined;
  result.backend = await choose(
    "Address of the Tenshi backend",
    result.backend,
    "http://localhost:3000",
  );
  result.template = await choose(
    `Template (${TEMPLATES.slice(0, 3).join(", ")})`,
    result.template,
    "neon",
  );
  result.accent ??=
    (await ask("Accent color, like #38bdf8 (Enter keeps the template's): ")).trim() || undefined;
  result.mobileNavigation = await choose(
    `Mobile navigation (${MOBILE_NAVIGATIONS.join(", ")})`,
    result.mobileNavigation,
    "tabs",
  );
  result.landing = await choose(
    `Public page before the sign-in (none, ${LANDING_TYPES.join(", ")})`,
    result.landing,
    "none",
  );
  result.breadcrumb = await yes("Show the breadcrumb", result.breadcrumb, true);
  result.commandPalette = await yes(
    "Show the command palette (Ctrl+K)",
    result.commandPalette,
    true,
  );
  result.themeMode = await choose(`Theme (${THEME_MODES.join(", ")})`, result.themeMode, "system");
  result.userCanChangeTheme = await yes(
    "Let each person change the theme",
    result.userCanChangeTheme,
    true,
  );
  result.languageSwitcher = await yes("Show the language switcher", result.languageSwitcher, true);
  if (result.hide === undefined) {
    const hint =
      offered === null
        ? ""
        : ` (the backend offers: ${offeredNames(offered).join(", ") || "nothing optional"})`;
    result.hide =
      list(
        await ask(
          `Features to hide even if the backend offers them${hint}, comma list or Enter for none: `,
        ),
      ) ?? [];
  }
  return result;
}

function offeredNames(capabilities: Capabilities): string[] {
  const names: string[] = [];
  if (capabilities.registration === true) names.push("REGISTRATION");
  if (capabilities.password_recovery === true) names.push("PASSWORD_RECOVERY");
  if (capabilities.two_factor === true) names.push("TWO_FACTOR");
  if ((capabilities.oauth_providers?.length ?? 0) > 0) names.push("SOCIAL_SIGN_IN");
  if (capabilities.news_emails === true) names.push("NEWS_PREFERENCES");
  return names;
}

/** The JSON of the file: only what differs from the defaults, so a small file is enough. */
export function buildConfig(answers: Answers): FrontendConfigInput {
  const config: Record<string, Record<string, unknown>> = {};
  const section = (name: string) => (config[name] ??= {});
  if (answers.name !== undefined && answers.name !== "Tenshi") section("BRAND").NAME = answers.name;
  if (answers.tagline !== undefined) section("BRAND").TAGLINE = answers.tagline;
  if (answers.template !== undefined && answers.template !== "neon")
    section("BRAND").TEMPLATE = answers.template;
  if (answers.accent !== undefined) {
    section("BRAND").COLORS = {
      DARK: { ACCENT: answers.accent },
      LIGHT: { ACCENT: answers.accent },
    };
  }
  if (answers.mobileNavigation !== undefined && answers.mobileNavigation !== "tabs") {
    section("LAYOUT").MOBILE_NAVIGATION = answers.mobileNavigation;
  }
  if (answers.breadcrumb === false) section("LAYOUT").BREADCRUMB = false;
  if (answers.commandPalette === false) section("LAYOUT").COMMAND_PALETTE = false;
  if (answers.languageSwitcher === false) section("LAYOUT").LANGUAGE_SWITCHER = false;
  if (answers.themeMode !== undefined && answers.themeMode !== "system")
    section("THEME").MODE = answers.themeMode;
  if (answers.userCanChangeTheme === false) section("THEME").USER_CAN_CHANGE = false;
  for (const feature of answers.hide ?? []) {
    if ((FEATURE_KEYS as readonly string[]).includes(feature.toUpperCase())) {
      section("FEATURES")[feature.toUpperCase()] = false;
    }
  }
  if (answers.landing !== undefined && answers.landing !== "none")
    config.LANDING = { ENABLED: true, TYPE: answers.landing };
  if (answers.locales !== undefined) section("I18N").LOCALES = answers.locales;
  if (answers.defaultLocale !== undefined) section("I18N").DEFAULT_LOCALE = answers.defaultLocale;
  return { $schema: "./tenshi-frontend-config.schema.json", ...config };
}

/** Names that `.env.local` must have, in the order they are written. */
const ENV_ORDER = [
  "TENSHI_API_URL",
  "TENSHI_API_KEY",
  "TENSHI_FRONTEND_SESSION_KEYS",
  "TENSHI_FRONTEND_ORIGIN",
] as const;

/** Adds to `.env.local` only the names it lacks; what is already there is never touched or printed. */
function writeEnv(io: CliIo, values: Record<(typeof ENV_ORDER)[number], string>): string[] {
  const path = io.files.join(io.cwd, ENV_FILE);
  const existing = io.files.read(path) ?? "";
  const present = new Set(
    [...existing.matchAll(/^\s*([A-Z0-9_]+)\s*=\s*\S/gm)].map((match) => match[1] as string),
  );
  const added = ENV_ORDER.filter((name) => !present.has(name) && values[name] !== "");
  if (added.length === 0) return [];
  const separator = existing === "" || existing.endsWith("\n") ? "" : "\n";
  io.files.write(
    path,
    `${existing}${separator}${added.map((name) => `${name}=${values[name]}`).join("\n")}\n`,
  );
  return added;
}

/** The name of the key in the `.env` of the backend (its installer writes it there). */
const BACKEND_KEY = /^\s*TENSHI_SECRET_API_KEY\s*=\s*["']?([^"'\r\n]+?)["']?\s*$/m;

/** The key from the `.env` of a backend on the same machine (`--backend-env=../backend/.env`): only that line is used. */
function keyOfBackendEnv(args: ParsedArgs, io: CliIo): string | null {
  const file = stringFlag(args, "backend-env");
  if (file === undefined) return null;
  const absolute = /^([A-Za-z]:|[\\/])/.test(file);
  const content = io.files.read(absolute ? file : io.files.join(io.cwd, file));
  const key = content === null ? undefined : BACKEND_KEY.exec(content)?.[1]?.trim();
  if (key === undefined) {
    io.out(`  WARNING  ${file} has no TENSHI_SECRET_API_KEY (or does not exist).`);
    return null;
  }
  io.out(`Read the API key from ${file} (not shown).`);
  return key;
}

/** The key that needs no question: the `.env` of the backend, stdin or the environment. */
async function givenApiKey(args: ParsedArgs, io: CliIo): Promise<string> {
  const shared = keyOfBackendEnv(args, io);
  if (shared !== null) return shared;
  if (args.flags["api-key-stdin"] === true && io.readStdin !== undefined) {
    return (await io.readStdin()).trim();
  }
  const fromEnv = io.env.TENSHI_API_KEY?.trim();
  return fromEnv ?? "";
}

async function askApiKey(args: ParsedArgs, io: CliIo): Promise<string> {
  if (io.ask !== undefined && args.flags.yes !== true) {
    return (await io.ask("API key of the backend (not shown): ", { secret: true })).trim();
  }
  return "";
}

async function loadCapabilities(
  io: CliIo,
  backend: string,
  apiKey: string,
): Promise<Capabilities | null> {
  try {
    const body = JSON.parse(
      await io.fetchText(`${backend.replace(/\/+$/, "")}/app/capabilities`, apiKeyHeader(apiKey)),
    ) as {
      data?: unknown;
    };
    return capabilitiesWireSchema.parse(body.data);
  } catch {
    return null;
  }
}

/** The file that comes with the project, or any other that only repeats the defaults: replacing it loses nothing. */
function onlyDefaults(text: string): boolean {
  try {
    const values = { ...(JSON.parse(text) as Record<string, unknown>), $schema: undefined };
    const empty = validateFrontendConfig({ $schema: undefined });
    const current = validateFrontendConfig(values);
    return (
      current.ok && empty.ok && JSON.stringify(current.config) === JSON.stringify(empty.config)
    );
  } catch {
    return false;
  }
}

/** Whether the JSON can be written: it is new, it only has defaults, or the person said yes (`--force` or the question). */
async function mayWriteConfig(args: ParsedArgs, io: CliIo, path: string): Promise<boolean> {
  const existing = io.files.read(path);
  if (existing === null || args.flags.force === true || onlyDefaults(existing)) return true;
  if (io.ask === undefined || args.flags.yes === true) return false;
  const reply = await io.ask(`${CONFIG_FILE} already has your settings. Replace it? (y/n) [n]: `);
  return reply.trim().toLowerCase().startsWith("y");
}

/** `init`: questions (or flags, or an answers file), then the JSON and `.env.local`, then `config check`. */
export async function runInit(argv: readonly string[], io: CliIo): Promise<number> {
  const args = parseArgs(argv);
  const parsed = readAnswers(args, io);
  if (typeof parsed === "string") {
    io.err(parsed);
    return 2;
  }
  const configPath = io.files.join(io.cwd, CONFIG_FILE);
  if (!(await mayWriteConfig(args, io, configPath))) {
    io.err(`${CONFIG_FILE} already exists. Edit it, or run init again with --force.`);
    return 1;
  }

  const backendGuess = parsed.backend ?? io.env.TENSHI_API_URL ?? "http://localhost:3000";
  const given = await givenApiKey(args, io);
  const offered = /^https?:\/\//i.test(backendGuess)
    ? await loadCapabilities(io, backendGuess, given)
    : null;
  if (offered === null)
    io.out(
      `Could not read ${backendGuess}/app/capabilities (backend off, older, or it needs its API key): continuing without it.`,
    );
  else io.out(`The backend offers: ${offeredNames(offered).join(", ") || "no optional features"}.`);

  const answers = args.flags.yes === true ? parsed : await askMissing(parsed, io, offered);
  const config = buildConfig(answers);
  const checked = validateFrontendConfig({ ...config, $schema: undefined });
  if (!checked.ok) {
    io.err("The answers make an invalid configuration:");
    for (const issue of checked.issues) io.err(`  PROBLEM  ${issue.path}: ${issue.problem}`);
    return 1;
  }
  io.files.write(configPath, `${JSON.stringify(config, null, 2)}\n`);
  io.out(`Wrote ${CONFIG_FILE}.`);
  if (answers.landing !== undefined && isLandingType(answers.landing)) {
    const words = writeLandingWords(io, answers.landing, checked.config.I18N.LOCALES);
    if (words.length > 0) io.out(`Wrote the sample words of the landing: ${words.join(", ")}.`);
  }

  const apiKey = given !== "" ? given : await askApiKey(args, io);
  const written = writeEnv(io, {
    TENSHI_API_URL: answers.backend ?? backendGuess,
    TENSHI_API_KEY: apiKey,
    TENSHI_FRONTEND_SESSION_KEYS: `v1:${randomBytes(32).toString("base64")}`,
    TENSHI_FRONTEND_ORIGIN: answers.origin ?? "http://localhost:3001",
  });
  io.out(
    written.length === 0
      ? `${ENV_FILE} already had every name.`
      : `${ENV_FILE}: added ${written.join(", ")}.`,
  );
  if (!/^\s*TENSHI_API_KEY\s*=\s*\S/m.test(io.files.read(io.files.join(io.cwd, ENV_FILE)) ?? "")) {
    io.out(
      "  WARNING  TENSHI_API_KEY is not set: add it to .env.local (run init with --backend-env=<the .env of the backend>, with --api-key-stdin, or edit the file).",
    );
  }

  const code = runConfig(["check"], io);
  if (code === 0) await checkBackend(["check", `--backend=${answers.backend ?? backendGuess}`], io);
  return code;
}
