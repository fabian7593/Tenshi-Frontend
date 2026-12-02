import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { resolveFrontendConfig, type ConfigIssue, type FrontendConfigResult } from "./schema";

/** File names: the base file and, with TENSHI_FRONTEND_ENV=<env>, `tenshi-frontend-config.<env>.json` on top. */
export const CONFIG_FILE = "tenshi-frontend-config.json";
export const SCHEMA_FILE = "tenshi-frontend-config.schema.json";
const ENV_NAME = /^[A-Za-z0-9_-]{1,32}$/;

export const envConfigFile = (environment: string): string =>
  `tenshi-frontend-config.${environment}.json`;

function readJson(path: string): { value: unknown } | { issue: ConfigIssue } {
  try {
    // A UTF-8 BOM would break JSON.parse
    return { value: JSON.parse(readFileSync(path, "utf8").replace(/^﻿/, "")) as unknown };
  } catch (error) {
    const reason = error instanceof SyntaxError ? "is not valid JSON" : "could not be read";
    return { issue: { path: path.split(/[\\/]/).pop() ?? path, problem: reason } };
  }
}

/** Loads the configuration of a project folder. Node only (it reads files); never import it from client code. */
export function loadFrontendConfig(
  folder: string,
  env: Readonly<Record<string, string | undefined>> = process.env,
): FrontendConfigResult {
  const layers: unknown[] = [];
  const files = [CONFIG_FILE];
  const environment = env.TENSHI_FRONTEND_ENV?.trim();
  if (environment !== undefined && environment !== "") {
    if (!ENV_NAME.test(environment)) {
      return {
        ok: false,
        issues: [{ path: "TENSHI_FRONTEND_ENV", problem: "must be letters, digits, - or _" }],
      };
    }
    files.push(envConfigFile(environment));
  }
  for (const name of files) {
    const path = join(folder, name);
    if (!existsSync(path)) continue;
    const read = readJson(path);
    if ("issue" in read) return { ok: false, issues: [read.issue] };
    // The editor hint is not a setting
    if (typeof read.value === "object" && read.value !== null) {
      layers.push({ ...(read.value as Record<string, unknown>), $schema: undefined });
    } else {
      return { ok: false, issues: [{ path: name, problem: "must be a JSON object" }] };
    }
  }
  return resolveFrontendConfig(layers, env);
}
