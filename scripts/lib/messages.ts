import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";

export type MessageTree = { [key: string]: string | MessageTree };

/** "a.b.c" -> text, for every leaf. */
export function flatten(tree: MessageTree, prefix = ""): Map<string, string> {
  const result = new Map<string, string>();
  for (const [key, value] of Object.entries(tree)) {
    const path = prefix === "" ? key : `${prefix}.${key}`;
    if (typeof value === "string") result.set(path, value);
    else for (const [inner, text] of flatten(value, path)) result.set(inner, text);
  }
  return result;
}

/** Names of the ICU arguments of a message: "Hello {name}, {count, plural, ...}" -> ["count", "name"]. */
export function placeholders(text: string): string[] {
  const names = new Set<string>();
  // The text of an option of a plural or a select is a message too: "one {person}" has no argument called "person"
  const read = (message: string): void => {
    for (const block of blocks(message)) {
      const [, name, kind, options = ""] =
        /^\s*([A-Za-z0-9_]+)\s*(?:,\s*(\w+)\s*(?:,([\s\S]*))?)?$/.exec(block) ?? [];
      if (name === undefined) continue;
      names.add(name);
      if (kind === "plural" || kind === "select" || kind === "selectordinal")
        for (const option of blocks(options)) read(option);
    }
  };
  read(text);
  return [...names].sort();
}

/** What is inside each pair of braces of the first level: "a {b} {c, plural, one {d}}" -> ["b", "c, plural, one {d}"]. */
function blocks(text: string): string[] {
  const found: string[] = [];
  let depth = 0;
  let start = 0;
  for (let i = 0; i < text.length; i++) {
    if (text[i] === "{" && depth++ === 0) start = i + 1;
    else if (text[i] === "}" && depth > 0 && --depth === 0) found.push(text.slice(start, i));
  }
  return found;
}

/** Names of the tags of a message: "Read the <terms>terms</terms>" -> ["terms"]. */
export function tagNames(text: string): string[] {
  return [...new Set([...text.matchAll(/<\/?(\w+)\/?>/g)].map((match) => match[1] ?? ""))].sort();
}

/** Problems between the same message file in several languages (key names only). */
export function compareLocales(sources: Record<string, MessageTree>): string[] {
  const problems: string[] = [];
  const flat = new Map(
    Object.entries(sources).map(([locale, tree]) => [locale, flatten(tree)] as const),
  );
  const keys = new Set([...flat.values()].flatMap((messages) => [...messages.keys()]));
  for (const key of [...keys].sort()) {
    const reference =
      [...flat.values()].map((messages) => messages.get(key)).find((text) => text !== undefined) ??
      "";
    for (const [locale, messages] of flat) {
      const text = messages.get(key);
      if (text === undefined) problems.push(`${locale}: missing key "${key}"`);
      else if (text.trim() === "") problems.push(`${locale}: empty text for "${key}"`);
      else if (placeholders(text).join() !== placeholders(reference).join()) {
        problems.push(`${locale}: "${key}" uses different arguments than the other languages`);
      } else if (tagNames(text).join() !== tagNames(reference).join()) {
        problems.push(`${locale}: "${key}" uses different tags than the other languages`);
      }
    }
  }
  return problems;
}

/** Folders with message files: `src/messages` and `src/features/<module>/messages`. */
export function messageFolders(root: string): string[] {
  const folders = [join(root, "src", "messages")];
  const features = join(root, "src", "features");
  if (existsSync(features)) {
    for (const entry of readdirSync(features, { withFileTypes: true })) {
      const folder = join(features, entry.name, "messages");
      if (entry.isDirectory() && existsSync(folder)) folders.push(folder);
    }
  }
  return folders.filter((folder) => existsSync(folder));
}

/** Reads every `<locale>.json` of a folder. */
export function readLocales(folder: string): Record<string, MessageTree> {
  const result: Record<string, MessageTree> = {};
  for (const file of readdirSync(folder)) {
    if (file.endsWith(".json"))
      result[file.slice(0, -5)] = JSON.parse(
        readFileSync(join(folder, file), "utf8"),
      ) as MessageTree;
  }
  return result;
}

/** A translator made with `useTranslations` or `getTranslations` (`namespace` = "" for the root). */
const TRANSLATOR =
  /const (\w+) = (?:await )?(?:useTranslations|getTranslations)\(\s*(?:"([^"]*)"|\{[^}]*namespace:\s*"([^"]*)"[^}]*\})?\s*\)/g;
/** A call with one literal key and no values: `t("key")`. */
const BARE_CALL = /\b(\w+)\(\s*"([\w.]+)"\s*\)/g;

/**
 * Calls `t("key")` with no values whose text has ICU arguments (`{name}`): next-intl logs an error and the person reads
 * the text without the name. Read from the source: the translator of a call is the last one made with that name above it.
 */
export function callsWithoutValues(
  source: string,
  texts: ReadonlyMap<string, string>,
): { line: number; call: string; key: string; missing: string[] }[] {
  const translators = [...source.matchAll(TRANSLATOR)].map((match) => ({
    at: match.index,
    name: match[1] ?? "",
    namespace: match[2] ?? match[3] ?? "",
  }));
  const found: { line: number; call: string; key: string; missing: string[] }[] = [];
  for (const call of source.matchAll(BARE_CALL)) {
    const translator = translators
      .filter((item) => item.name === call[1] && item.at < call.index)
      .at(-1);
    if (translator === undefined) continue;
    const key =
      translator.namespace === "" ? (call[2] ?? "") : `${translator.namespace}.${call[2]}`;
    const missing = placeholders(texts.get(key) ?? "");
    if (missing.length === 0) continue;
    const line = source.slice(0, call.index).split("\n").length;
    found.push({ line, call: call[0], key, missing });
  }
  return found;
}

/** The code files of `src` (tests left out). */
function codeFiles(folder: string): string[] {
  if (!existsSync(folder)) return [];
  return readdirSync(folder, { withFileTypes: true }).flatMap((entry) => {
    const path = join(folder, entry.name);
    if (entry.isDirectory()) return codeFiles(path);
    return /\.tsx?$/.test(entry.name) && !/\.test\.tsx?$/.test(entry.name) ? [path] : [];
  });
}

/** Every call of the project that leaves out the values its text asks for (the texts of `locale`). */
export function checkCalls(root: string, locale: string): string[] {
  const texts = new Map<string, string>();
  for (const folder of messageFolders(root)) {
    const tree = readLocales(folder)[locale];
    if (tree !== undefined) for (const [key, text] of flatten(tree)) texts.set(key, text);
  }
  return codeFiles(join(root, "src")).flatMap((file) =>
    callsWithoutValues(readFileSync(file, "utf8"), texts).map(
      ({ line, call, key, missing }) =>
        `${file.slice(root.length + 1).replaceAll("\\", "/")}:${line}: ${call} leaves out ${missing.map((name) => `{${name}}`).join(", ")} of "${key}"`,
    ),
  );
}

/** Where the message files of the features are loaded: a file that is not here is never read by the app. */
const LOADERS = "src/messages/features.ts";

/** Texts the generator left in English: `{ "<module>": { "<locale>": ["columns.name", ...] } }`. */
export const UNTRANSLATED_FILE = ".tenshi-frontend/untranslated.json";
export type UntranslatedMarks = Record<string, Record<string, string[]>>;

export function parseMarks(text: string | null): UntranslatedMarks {
  return text === null ? {} : (JSON.parse(text) as UntranslatedMarks);
}

/** The marked texts that are still the English ones, as `<file>: <keys>`. Translating one is enough to clear it. */
export function untranslatedTexts(root: string, locales: readonly string[]): string[] {
  const file = join(root, UNTRANSLATED_FILE);
  const marks = parseMarks(existsSync(file) ? readFileSync(file, "utf8") : null);
  return Object.entries(marks).flatMap(([module, byLocale]) => {
    const folder = join(root, "src", "features", module, "messages");
    if (!existsSync(folder)) return [];
    const sources = readLocales(folder);
    const english = flatten(sources.en ?? {});
    return Object.entries(byLocale).flatMap(([locale, keys]) => {
      const tree = sources[locale];
      if (tree === undefined || !locales.includes(locale)) return [];
      const texts = flatten(tree);
      const left = keys.filter((key) => {
        const text = texts.get(`${module}.${key}`);
        return text !== undefined && text === english.get(`${module}.${key}`);
      });
      return left.length === 0
        ? []
        : [`src/features/${module}/messages/${locale}.json: ${left.join(", ")}`];
    });
  });
}

/**
 * The languages of `required` in every folder: same keys, same arguments, no empty text, loaded by the app; and the
 * calls that leave out the values of their text. A file of a language that is not active is not looked at.
 */
export function checkMessages(root: string, required: readonly string[]): string[] {
  const problems: string[] = [];
  const loadersFile = join(root, LOADERS);
  const loaders = existsSync(loadersFile) ? readFileSync(loadersFile, "utf8") : null;
  for (const folder of messageFolders(root)) {
    const files = readLocales(folder);
    const sources = Object.fromEntries(
      Object.entries(files).filter(([locale]) => required.includes(locale)),
    );
    const label = folder.slice(root.length + 1).replaceAll("\\", "/");
    for (const locale of required) {
      if (!(locale in sources)) problems.push(`${label}: missing ${locale}.json`);
      else if (
        loaders !== null &&
        label !== "src/messages" &&
        !loaders.includes(`${label.slice("src/".length)}/${locale}.json`)
      )
        problems.push(`${LOADERS}: does not load ${label}/${locale}.json`);
    }
    for (const problem of compareLocales(sources)) problems.push(`${label}: ${problem}`);
  }
  // The languages carry the same arguments (checked above), so one of them is enough
  const first = required[0];
  if (first !== undefined) problems.push(...checkCalls(root, first));
  return problems;
}
