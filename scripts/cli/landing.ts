import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import {
  LANDING_HEROES,
  LANDING_SECTIONS,
  LANDING_TYPES,
  type LandingType,
} from "../../src/lib/frontend-config/landing";
import { validateFrontendConfig, type FrontendConfig } from "../../src/lib/frontend-config/schema";
import { LANDING_FOLDER, missingParts, readLandingTexts } from "../../src/features/landing/texts";
import { parseArgs, stringFlag } from "./args";
import type { CliIo } from "./io";

/** `landing`: the public page of the SaaS on or off, and the files of its words (specs/150-landing.md, section 6). */

const CONFIG_FILE = "tenshi-frontend-config.json";
const USAGE = `Usage: landing --type=<${LANDING_TYPES.join("|")}> [--hero=<auto|${LANDING_HEROES.join("|")}>] [--sections=<comma list>]
       landing --off`;

export const isLandingType = (value: string): value is LandingType =>
  (LANDING_TYPES as readonly string[]).includes(value);

/** The sample words of one kind, as the file of a language holds them. */
function sampleText(locale: string, type: LandingType): string {
  const path = fileURLToPath(
    new URL(`../../src/features/landing/samples/${locale}.json`, import.meta.url),
  );
  const samples = JSON.parse(readFileSync(path, "utf8")) as Record<LandingType, unknown>;
  return `${JSON.stringify(samples[type], null, 2)}\n`;
}

const pathOf = (io: CliIo, locale: string): string =>
  io.files.join(io.cwd, LANDING_FOLDER, `${locale}.json`);

const parse = (text: string): unknown => JSON.parse(text.replace(/^\uFEFF/, ""));

/** Writes the sample words of [type] for the languages that have no file yet. What the project wrote is never touched. */
export function writeLandingWords(
  io: CliIo,
  type: LandingType,
  locales: readonly string[],
): string[] {
  const missing = locales.filter((locale) => !io.files.exists(pathOf(io, locale)));
  for (const locale of missing) io.files.write(pathOf(io, locale), sampleText(locale, type));
  return missing.map((locale) => `${LANDING_FOLDER}/${locale}.json`);
}

/** What `config check` says about a landing that is on: a broken file fails, an incomplete one warns. */
export function checkLanding({ LANDING, I18N }: FrontendConfig, io: CliIo): boolean {
  if (!LANDING.ENABLED) return true;
  io.out(`  landing ${LANDING.TYPE}`);
  let valid = true;
  for (const locale of I18N.LOCALES) {
    const file = `${LANDING_FOLDER}/${locale}.json`;
    const text = io.files.read(pathOf(io, locale));
    if (text === null) {
      const inDefault =
        locale !== I18N.DEFAULT_LOCALE && io.files.exists(pathOf(io, I18N.DEFAULT_LOCALE));
      io.out(
        `  WARNING  ${file} does not exist: the page ${inDefault ? `is shown in ${I18N.DEFAULT_LOCALE}` : "shows the words of the sample"}`,
      );
      continue;
    }
    const read = readLandingTexts(text);
    if (!read.ok) {
      valid = false;
      for (const { path, problem } of read.problems)
        io.err(`  PROBLEM  ${file}: ${path} ${problem}`);
      continue;
    }
    const missing = missingParts(LANDING, read.texts);
    if (missing.length > 0)
      io.out(`  WARNING  ${file} has no words for ${missing.join(", ")}: left out of the page`);
    if (JSON.stringify(parse(text)) === JSON.stringify(parse(sampleText(locale, LANDING.TYPE))))
      io.out(`  WARNING  ${file} still has the words of the sample: search engines skip the page`);
  }
  return valid;
}

const listOf = (value: string): string[] =>
  value
    .split(",")
    .map((item) => item.trim())
    .filter(Boolean);

/** The settings the flags ask for, over the ones there are; a text is what is wrong with them. */
function changed(
  argv: readonly string[],
  current: Record<string, unknown>,
): Record<string, unknown> | string {
  const args = parseArgs(argv);
  if (args.flags.off === true) return { ...current, ENABLED: false };
  const type = stringFlag(args, "type");
  const hero = stringFlag(args, "hero");
  const sections = stringFlag(args, "sections");
  if (type === undefined && hero === undefined && sections === undefined) return USAGE;
  if (type !== undefined && !isLandingType(type))
    return `Unknown type "${type}". Types: ${LANDING_TYPES.join(", ")}.`;
  if (hero !== undefined && !["auto", ...LANDING_HEROES].includes(hero))
    return `Unknown opening "${hero}". Openings: auto, ${LANDING_HEROES.join(", ")}.`;
  const names = sections === undefined ? undefined : listOf(sections);
  const unknown = names?.find((name) => !(LANDING_SECTIONS as readonly string[]).includes(name));
  if (unknown !== undefined)
    return `Unknown section "${unknown}". Sections: ${LANDING_SECTIONS.join(", ")}.`;
  // Another kind starts from its own opening and sections, not from the ones of the kind before
  const sameType = type === undefined || type === (current.TYPE ?? "self-service");
  return {
    ...(sameType ? current : {}),
    ...(current.IMAGE === undefined ? {} : { IMAGE: current.IMAGE }),
    ENABLED: true,
    ...(type === undefined ? {} : { TYPE: type }),
    ...(hero === undefined ? {} : { HERO: hero }),
    ...(names === undefined ? {} : { SECTIONS: names }),
  };
}

export function runLanding(argv: readonly string[], io: CliIo): number {
  const path = io.files.join(io.cwd, CONFIG_FILE);
  let file: Record<string, unknown>;
  try {
    file = parse(io.files.read(path) ?? "{}") as Record<string, unknown>;
  } catch {
    io.err(`${CONFIG_FILE} is not valid JSON.`);
    return 1;
  }
  const landing = changed(argv, (file.LANDING ?? {}) as Record<string, unknown>);
  if (typeof landing === "string") {
    io.err(landing);
    return 2;
  }
  const next = { ...file, LANDING: landing };
  const checked = validateFrontendConfig({ ...next, $schema: undefined });
  if (!checked.ok) {
    io.err("Nothing was changed: the configuration would not be valid.");
    for (const issue of checked.issues) io.err(`  PROBLEM  ${issue.path}: ${issue.problem}`);
    return 1;
  }
  io.files.write(path, `${JSON.stringify(next, null, 2)}\n`);
  const { LANDING, I18N } = checked.config;
  if (!LANDING.ENABLED) {
    io.out("The landing is off: the address of the app goes to the sign-in. Its words stay.");
    return 0;
  }
  io.out(`The landing is on (${LANDING.TYPE}).`);
  const written = writeLandingWords(io, LANDING.TYPE, I18N.LOCALES);
  if (written.length > 0)
    io.out(`Wrote the sample words, for you to replace: ${written.join(", ")}.`);
  return 0;
}
