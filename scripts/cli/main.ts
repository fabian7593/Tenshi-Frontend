import { parseArgs } from "./args";
import { runCheck } from "./check";
import { checkBackend, runConfig } from "./config";
import { runContract } from "./contract";
import { runDoctor } from "./doctor";
import { runDocs } from "./docs";
import { runInit } from "./init";
import { runPreview } from "./preview";
import type { CliIo } from "./io";

const HELP = `Tenshi Frontend CLI: npm run tf -- <command>  (tw is a temporary alias)

  init [--yes] [--force] [--answers=<file>] [--api-key-stdin] [--name= --backend= --origin= --template= --accent=
        --mobile-navigation= --breadcrumb= --command-palette= --theme-mode= --user-can-change-theme=
        --language-switcher= --hide=<FEATURES> --locales= --default-locale=]
                                              asks the questions (or takes flags / an answers file), writes
                                              tenshi-frontend-config.json and .env.local, then runs config check
  preview --template=<neon|halo|ink> --mobile-navigation=<tabs|drawer> [--theme-mode= --radius= --density= --port=3401]
                                              starts the app with that combination, the config file untouched
  docs screenshots [--check]                  takes the gallery of templates (Playwright, mock backend); --check
                                              only verifies that it is not older than the templates
  doctor [--production]                   check the environment (names only, never values)
  config check [--backend[=<address>]]        validate tenshi-frontend-config.json (no secrets, valid values, contrast);
                                              with --backend also what the backend offers (GET /app/capabilities)
  config schema [--check]                     write (or verify) tenshi-frontend-config.schema.json
  contract sync --from=<backend folder>      copy openapi.json and generate the types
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
    case "config": {
      const code = runConfig(rest, io);
      if (code === 0 && rest[0] === "check") await checkBackend(rest, io);
      return code;
    }
    case "init":
      return runInit(rest, io);
    case "preview":
      return runPreview(rest, io);
    case "docs":
      return runDocs(rest, io);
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
