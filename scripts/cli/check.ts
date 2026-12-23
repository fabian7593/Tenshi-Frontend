import { parseArgs } from "./args";
import type { CliIo } from "./io";

export interface CheckStep {
  name: string;
  /** Arguments of `npm`. */
  npm: readonly string[];
}

/**
 * What the CI runs, in the same order (typecheck first: cheap and loud). The gallery of templates is not here: it is
 * checked when a phase closes and when a version is published (`release.yml`).
 */
export const CHECK_STEPS: readonly CheckStep[] = [
  { name: "audit", npm: ["audit", "--audit-level=high"] },
  { name: "licenses", npm: ["run", "licenses"] },
  { name: "typecheck", npm: ["run", "typecheck"] },
  { name: "lint", npm: ["run", "lint"] },
  { name: "messages", npm: ["run", "messages"] },
  { name: "contract", npm: ["run", "contract:check"] },
  { name: "config schema", npm: ["run", "tf", "--", "config", "schema", "--check"] },
  { name: "map", npm: ["run", "tf", "--", "map", "--check"] },
  { name: "tests", npm: ["run", "test:coverage"] },
  { name: "build and secret scan", npm: ["run", "secret-scan"] },
];

/** `check`: runs every step and reports the ones that failed. `--keep-going` does not stop at the first one. */
export function runCheck(
  argv: readonly string[],
  io: CliIo,
  steps: readonly CheckStep[] = CHECK_STEPS,
): number {
  const keepGoing = parseArgs(argv).flags["keep-going"] === true;
  const failed: string[] = [];
  for (const step of steps) {
    io.out(`==> ${step.name}`);
    if (io.runNpm(step.npm) !== 0) {
      failed.push(step.name);
      if (!keepGoing) break;
    }
  }
  if (failed.length > 0) {
    io.err(`check failed: ${failed.join(", ")}`);
    return 1;
  }
  io.out("check passed");
  return 0;
}
