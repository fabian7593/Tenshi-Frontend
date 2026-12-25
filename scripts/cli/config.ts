import { checkTheme, readThemes } from "../../src/lib/design/contrast";
import { resolveOnAccent, resolveTheme } from "../../src/lib/design/templates";
import {
  frontendConfigJsonSchema,
  resolveFrontendConfig,
  type ConfigIssue,
} from "../../src/lib/frontend-config/schema";
import { capabilitiesWireSchema, capabilityWarnings } from "../../src/lib/capabilities";
import { parseArgs } from "./args";
import type { CliIo } from "./io";
import { checkLanding } from "./landing";

const CONFIG_FILE = "tenshi-frontend-config.json";
const SCHEMA_FILE = "tenshi-frontend-config.schema.json";

export const schemaText = (): string => `${JSON.stringify(frontendConfigJsonSchema(), null, 2)}\n`;

function readLayer(io: CliIo, name: string, issues: ConfigIssue[]): unknown {
  const text = io.files.read(io.files.join(io.cwd, name));
  if (text === null) return undefined;
  try {
    const value = JSON.parse(text.replace(/^﻿/, "")) as unknown;
    if (typeof value !== "object" || value === null || Array.isArray(value)) {
      issues.push({ path: name, problem: "must be a JSON object" });
      return undefined;
    }
    return { ...(value as Record<string, unknown>), $schema: undefined };
  } catch {
    issues.push({ path: name, problem: "is not valid JSON" });
    return undefined;
  }
}

/** The configuration of the folder, with the same layers as the app: file, environment file, variables. */
export function readConfig(io: CliIo) {
  const issues: ConfigIssue[] = [];
  const layers = [readLayer(io, CONFIG_FILE, issues)];
  const environment = io.env.TENSHI_FRONTEND_ENV?.trim();
  if (environment !== undefined && environment !== "") {
    if (!/^[A-Za-z0-9_-]{1,32}$/.test(environment)) {
      issues.push({ path: "TENSHI_FRONTEND_ENV", problem: "must be letters, digits, - or _" });
    } else {
      layers.push(readLayer(io, `tenshi-frontend-config.${environment}.json`, issues));
    }
  }
  if (issues.length > 0) return { ok: false as const, issues };
  return resolveFrontendConfig(layers, io.env);
}

/** The header a backend asks for in every call (`SERVER.VALIDATE_API_KEY`), or nothing without a key. */
export const apiKeyHeader = (key: string | undefined): Record<string, string> | undefined =>
  key === undefined || key.trim() === "" ? undefined : { "x-api-key": key.trim() };

/**
 * `config check --backend[=<address>]`: asks the backend what it offers (`GET /app/capabilities`) and warns about what the
 * configuration asks for and the backend lacks. The address is the flag, or `TENSHI_API_URL` of the environment or of
 * `.env.local`. Warnings only: a backend that is off or older must not break a build.
 */
export async function checkBackend(argv: readonly string[], io: CliIo): Promise<void> {
  const args = parseArgs(argv);
  const flag = args.flags.backend;
  if (flag === undefined) return;
  const envFile = io.files.read(io.files.join(io.cwd, ".env.local")) ?? "";
  const fromFile = /^TENSHI_API_URL=["']?([^"'\r\n]*)/m.exec(envFile)?.[1];
  const keyFromFile = /^TENSHI_API_KEY=["']?([^"'\r\n]*)/m.exec(envFile)?.[1];
  const base = typeof flag === "string" ? flag : (io.env.TENSHI_API_URL ?? fromFile);
  if (base === undefined || !/^https?:\/\//i.test(base)) {
    io.out("  WARNING  --backend needs an http(s) address (or TENSHI_API_URL)");
    return;
  }
  const result = readConfig(io);
  if (!result.ok) return;
  let capabilities;
  try {
    const text = await io.fetchText(
      `${base.replace(/\/+$/, "")}/app/capabilities`,
      apiKeyHeader(io.env.TENSHI_API_KEY ?? keyFromFile),
    );
    const body = JSON.parse(text) as { data?: unknown };
    capabilities = capabilitiesWireSchema.parse(body.data);
  } catch {
    io.out(
      "  WARNING  the backend did not answer GET /app/capabilities (not running, older, or another API key)",
    );
    return;
  }
  io.out(
    `  backend: registration ${String(capabilities.registration)}, two-factor ${String(capabilities.two_factor)}`,
  );
  for (const warning of capabilityWarnings(result.config, capabilities)) {
    io.out(`  WARNING  ${warning.path}: ${warning.problem}`);
  }
}

/** `config check` and `config schema`. */
export function runConfig(argv: readonly string[], io: CliIo): number {
  const args = parseArgs(argv);
  const [action] = args.positionals;
  if (action === "schema") {
    const text = schemaText();
    const path = io.files.join(io.cwd, SCHEMA_FILE);
    if (args.flags.check === true) {
      if (io.files.read(path) === text) {
        io.out(`${SCHEMA_FILE} is up to date.`);
        return 0;
      }
      io.err(`${SCHEMA_FILE} is old: run npm run tf -- config schema`);
      return 1;
    }
    io.files.write(path, text);
    io.out(`Wrote ${SCHEMA_FILE}.`);
    return 0;
  }
  if (action !== "check") {
    io.err("Usage: config check | config schema [--check]");
    return 2;
  }

  const result = readConfig(io);
  if (!result.ok) {
    io.err(`${CONFIG_FILE}: problems found`);
    for (const issue of result.issues) io.err(`  PROBLEM  ${issue.path}: ${issue.problem}`);
    return 1;
  }
  io.out(`${CONFIG_FILE}: valid`);
  const { BRAND, THEME, LAYOUT, I18N } = result.config;
  io.out(
    `  template ${BRAND.TEMPLATE}, theme ${THEME.MODE}, mobile navigation ${LAYOUT.MOBILE_NAVIGATION}`,
  );
  io.out(`  languages ${I18N.LOCALES.join(", ")} (default ${I18N.DEFAULT_LOCALE})`);
  for (const warning of result.warnings) io.out(`  WARNING  ${warning.path}: ${warning.problem}`);

  const theme = resolveTheme(BRAND);
  let failed = !checkLanding(result.config, io);
  for (const name of ["dark", "light"] as const) {
    const setting = BRAND.COLORS[name === "dark" ? "DARK" : "LIGHT"].ON_ACCENT;
    const tokens = theme[name];
    const pick = resolveOnAccent(tokens.accent as string, name, setting);
    io.out(
      `  ${name}: text on the accent ${pick.color} (${pick.auto ? "auto" : "forced"}, contrast ${pick.ratio.toFixed(1)})`,
    );
    if (!pick.auto && pick.ratio < 4.5) {
      io.out(`  WARNING  BRAND.COLORS.${name.toUpperCase()}.ON_ACCENT: fails WCAG AA (needs 4.5)`);
    }
  }
  // The auth brand panel keeps the values of tokens.css; the rest comes from the template
  const css = io.files.read(io.files.join(io.cwd, "src", "styles", "tokens.css"));
  if (css !== null) {
    const base = readThemes(css);
    for (const name of ["dark", "light"] as const) {
      for (const failure of checkTheme(name, { ...base[name], ...theme[name] })) {
        failed = true;
        io.err(
          `  PROBLEM  ${failure.theme}: ${failure.pair} has contrast ${failure.ratio} (needs ${failure.min})`,
        );
      }
    }
  }
  return failed ? 1 : 0;
}
