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
