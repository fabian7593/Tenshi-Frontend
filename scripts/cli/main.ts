import { parseArgs } from "./args";
import { runCheck } from "./check";
import { runContract } from "./contract";
import { runDoctor } from "./doctor";
import type { CliIo } from "./io";

const HELP = `Tenshi Web CLI: npm run tw -- <command>

  doctor [--production]                       check the environment (names only, never values)
  contract sync --from=<backend folder>       copy openapi.json and generate the types
  contract sync --url=<address>               the same, from a running backend
  contract sync --check [--from=|--url=]      fail when contract/ is old
  check [--keep-going]                        everything the CI runs
  generate ...                                planned for phase 1c
  map                                         planned for phase 1c`;

/** Entry of the CLI. Returns the exit code. */
export async function main(argv: readonly string[], io: CliIo): Promise<number> {
  const [command, ...rest] = argv;
  switch (command) {
    case "doctor":
      return runDoctor(rest, io);
    case "contract":
      return runContract(rest, io);
    case "check":
      return runCheck(rest, io);
    case "generate":
    case "map":
      io.err(`"${command}" arrives with phase 1c (generator and map).`);
      return 2;
    case undefined:
    case "help":
      io.out(HELP);
      return command === undefined ? 2 : 0;
    default:
      io.err(`Unknown command "${command}".`);
      io.out(HELP);
      return 2;
  }
}

export { parseArgs };
