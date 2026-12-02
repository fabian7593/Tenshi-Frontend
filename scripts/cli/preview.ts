import { resolveFrontendConfig } from "../../src/lib/frontend-config/schema";
import { parseArgs, stringFlag } from "./args";
import type { CliIo } from "./io";

/** Flags of `preview` and the `TENSHI_FRONTEND__*` variable each one sets (the config file is never touched). */
const FLAG_TO_VARIABLE: Readonly<Record<string, string>> = {
  template: "TENSHI_FRONTEND__BRAND__TEMPLATE",
  "mobile-navigation": "TENSHI_FRONTEND__LAYOUT__MOBILE_NAVIGATION",
  "theme-mode": "TENSHI_FRONTEND__THEME__MODE",
  radius: "TENSHI_FRONTEND__BRAND__RADIUS",
  density: "TENSHI_FRONTEND__BRAND__DENSITY",
  name: "TENSHI_FRONTEND__BRAND__NAME",
};

/** The environment `preview` starts the app with. Exported for the tests. */
export function previewEnvironment(argv: readonly string[]): Record<string, string> {
  const args = parseArgs(argv);
  const env: Record<string, string> = {
    PORT: stringFlag(args, "port") ?? "3401",
    // Its own build folder: it never touches the one of a `next dev` that is already running
    TENSHI_FRONTEND_DIST_DIR: ".next-preview",
  };
  for (const [flag, variable] of Object.entries(FLAG_TO_VARIABLE)) {
    const value = stringFlag(args, flag);
    if (value !== undefined) env[variable] = value;
  }
  return env;
}

/**
 * `preview --template=halo --mobile-navigation=drawer [--port=3401]`: starts the app with that combination without
 * touching tenshi-frontend-config.json. The combination is validated first, so a typo stops here with the paths.
 */
export function runPreview(argv: readonly string[], io: CliIo): number {
  const env = previewEnvironment(argv);
  if (!/^\d{2,5}$/.test(env.PORT ?? "")) {
    io.err("--port must be a number.");
    return 2;
  }
  if (["3000", "3001", "3300"].includes(env.PORT ?? "")) {
    io.err(`Port ${env.PORT ?? ""} belongs to another service: pick another one with --port.`);
    return 2;
  }
  const fileText = io.files.read(io.files.join(io.cwd, "tenshi-frontend-config.json"));
  let layer: unknown;
  try {
    layer = fileText === null ? undefined : JSON.parse(fileText.replace(/^﻿/, ""));
  } catch {
    io.err("tenshi-frontend-config.json is not valid JSON.");
    return 1;
  }
  const checked = resolveFrontendConfig([layer], { ...io.env, ...env });
  if (!checked.ok) {
    io.err("This combination is not valid:");
    for (const issue of checked.issues) io.err(`  PROBLEM  ${issue.path}: ${issue.problem}`);
    return 1;
  }
  const { BRAND, LAYOUT } = checked.config;
  io.out(
    `Preview: template ${BRAND.TEMPLATE}, mobile navigation ${LAYOUT.MOBILE_NAVIGATION}, on http://localhost:${env.PORT ?? ""}`,
  );
  if (io.run === undefined) {
    io.err("This machine cannot start programs from the command line.");
    return 1;
  }
  return io.run("node", ["scripts/dev.mjs"], env);
}
