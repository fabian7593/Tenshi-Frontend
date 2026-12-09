import { createHash } from "node:crypto";
import { parseArgs } from "./args";
import type { CliIo } from "./io";

export const GALLERY_DIR = "docs/assets/templates";
export const MANIFEST = `${GALLERY_DIR}/manifest.json`;

/** Everything a screenshot of a template depends on: the looks, the derivation, the tokens and the shell. */
export const GALLERY_SOURCES = [
  "src/lib/design/template-looks.ts",
  "src/lib/design/templates.ts",
  "src/lib/design/theme-css.ts",
  "src/styles/tokens.css",
  "src/components/shell/app-shell.tsx",
  "src/components/shell/sidebar.tsx",
  "src/components/shell/phone-bar.tsx",
  "src/components/shell/topbar.tsx",
  "src/components/shell/tab-bar.tsx",
];

/** Fingerprint of the sources of the look (line endings do not count). */
export function galleryHash(io: Pick<CliIo, "files" | "cwd">): string {
  const hash = createHash("sha256");
  for (const file of GALLERY_SOURCES) {
    const text = io.files.read(io.files.join(io.cwd, file)) ?? "";
    hash.update(`${file}\n${text.replace(/\r\n/g, "\n")}\n`);
  }
  return hash.digest("hex");
}

/**
 * `docs screenshots`: takes the gallery with Playwright.
 * - `--check`: only checks that the gallery is not older than the looks (fast; no browser).
 * - `--compare`: takes the screenshots into a temporary folder and compares them with the gallery with a tolerance; it
 *   never writes in the repository.
 */
export function runDocs(argv: readonly string[], io: CliIo): number {
  const args = parseArgs(argv);
  const [topic] = args.positionals;
  if (topic !== "screenshots") {
    io.err("Usage: docs screenshots [--check | --compare]");
    return 2;
  }
  if (args.flags.check === true) {
    const text = io.files.read(io.files.join(io.cwd, MANIFEST));
    let recorded: string | undefined;
    try {
      recorded = text === null ? undefined : (JSON.parse(text) as { hash?: string }).hash;
    } catch {
      recorded = undefined;
    }
    if (recorded === galleryHash(io)) {
      io.out("The gallery of templates is up to date.");
      return 0;
    }
    io.err(
      "The gallery of templates is older than the templates: run npm run tf -- docs screenshots",
    );
    return 1;
  }
  if (io.run === undefined) {
    io.err("This machine cannot start programs from the command line.");
    return 1;
  }
  const script = ["node_modules/tsx/dist/cli.mjs", "scripts/docs-screenshots.ts"];
  return io.run("node", args.flags.compare === true ? [...script, "--compare"] : script, {});
}
