import { ENV_NAMES, parseEnvironment } from "../../src/lib/config/schema";
import { parseArgs } from "./args";
import { readConfig } from "./config";
import type { CliIo } from "./io";

/** Reads `NAME=value` lines (comments and quotes allowed). */
export function parseDotenv(text: string): Record<string, string> {
  const result: Record<string, string> = {};
  for (const raw of text.split(/\r?\n/)) {
    const line = raw.trim();
    if (line === "" || line.startsWith("#")) continue;
    const equals = line.indexOf("=");
    if (equals <= 0) continue;
    const name = line.slice(0, equals).trim();
    let value = line.slice(equals + 1).trim();
    if (value.length >= 2 && (value[0] === '"' || value[0] === "'") && value.endsWith(value[0])) {
      value = value.slice(1, -1);
    }
    result[name] = value;
  }
  return result;
}

const MIN_NODE: readonly [number, number] = [22, 13];

export function nodeIsSupported(version: string): boolean {
  const [major = 0, minor = 0] = version.replace(/^v/, "").split(".").map(Number);
  return major > MIN_NODE[0] || (major === MIN_NODE[0] && minor >= MIN_NODE[1]);
}

/**
 * `doctor`: checks the environment and prints variable NAMES and verdicts, never values. Reads `.env.local`
 * (then `.env`) of the project folder when present; the real environment wins.
 */
export function runDoctor(argv: readonly string[], io: CliIo): number {
  const args = parseArgs(argv);
  const production = args.flags.production === true || io.env.NODE_ENV === "production";
  let failed = false;

  io.out(
    `Node ${io.nodeVersion}: ${nodeIsSupported(io.nodeVersion) ? "OK" : `PROBLEM (needs ${MIN_NODE.join(".")} or newer)`}`,
  );
  if (!nodeIsSupported(io.nodeVersion)) failed = true;

  const fromFiles: Record<string, string> = {};
  for (const file of [".env", ".env.local"]) {
    const text = io.files.read(io.files.join(io.cwd, file));
    if (text !== null) {
      Object.assign(fromFiles, parseDotenv(text));
      io.out(`Read ${file}`);
    }
  }
  const env: Record<string, string | undefined> = { ...fromFiles, ...io.env };

  const result = parseEnvironment(env, { production });
  const problems = new Map<string, string[]>();
  if (!result.ok) {
    for (const problem of result.problems)
      problems.set(problem.name, [...(problems.get(problem.name) ?? []), problem.problem]);
  }
  io.out(`Rules: ${production ? "production" : "development"}`);
  for (const name of ENV_NAMES) {
    const found = problems.get(name);
    if (found !== undefined) {
      failed = true;
      io.out(`  PROBLEM  ${name}: ${found.join("; ")}`);
    } else if ((env[name] ?? "").trim() === "") {
      io.out(`  default  ${name}`);
    } else {
      io.out(`  OK       ${name}`);
    }
  }

  // Old names of the variables (phase 1c renamed them): say so instead of ignoring them silently.
  for (const name of Object.keys(env)) {
    if (name.startsWith("TENSHI_WEB_")) {
      io.out(`  RENAMED  ${name}: now ${name.replace("TENSHI_WEB_", "TENSHI_FRONTEND_")}`);
    }
  }

  const frontendConfig = readConfig(io);
  if (frontendConfig.ok) {
    io.out("Configuration: tenshi-frontend-config.json valid");
  } else {
    failed = true;
    for (const issue of frontendConfig.issues)
      io.out(`  PROBLEM  tenshi-frontend-config.json ${issue.path}: ${issue.problem}`);
  }

  const version = io.files.read(io.files.join(io.cwd, "contract", "VERSION"));
  io.out(
    version === null
      ? "Contract: not synced yet (npm run tf -- contract sync)"
      : `Contract: backend ${version.trim()}`,
  );
  io.out(failed ? "Result: problems found" : "Result: ready");
  return failed ? 1 : 0;
}
