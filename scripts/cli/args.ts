export interface ParsedArgs {
  positionals: string[];
  flags: Record<string, string | true>;
}

/** `a b --flag --name=value` -> positionals ["a","b"], flags { flag: true, name: "value" }. */
export function parseArgs(argv: readonly string[]): ParsedArgs {
  const positionals: string[] = [];
  const flags: Record<string, string | true> = {};
  for (const item of argv) {
    if (!item.startsWith("--")) {
      positionals.push(item);
      continue;
    }
    const body = item.slice(2);
    const equals = body.indexOf("=");
    if (equals < 0) flags[body] = true;
    else flags[body.slice(0, equals)] = body.slice(equals + 1);
  }
  return { positionals, flags };
}

export function stringFlag(args: ParsedArgs, name: string): string | undefined {
  const value = args.flags[name];
  return typeof value === "string" ? value : undefined;
}

/**
 * Flags that `npm run tf -- ...` can lose. Windows PowerShell removes the `--` before it reaches npm, and npm then keeps
 * `--check` and `--dry-run` for itself (as the variables `npm_config_check` and `npm_config_dry_run`) instead of passing
 * them on: a `--check` would write files and a `--dry-run` would do the real thing. They are put back from the
 * environment so the command does what it was told, in any shell.
 */
export function withNpmFlags(
  argv: readonly string[],
  env: Readonly<Record<string, string | undefined>>,
): string[] {
  const restored = [...argv];
  for (const [flag, variable] of [
    ["check", "npm_config_check"],
    ["dry-run", "npm_config_dry_run"],
  ] as const) {
    if (env[variable] === "true" && !restored.includes(`--${flag}`)) restored.push(`--${flag}`);
  }
  return restored;
}
