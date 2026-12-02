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
  for (const match of text.matchAll(/\{\s*([A-Za-z0-9_]+)\s*[,}]/g)) {
    if (match[1] !== undefined) names.add(match[1]);
  }
  return [...names].sort();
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

/** Locales every folder must have. */
export function checkMessages(root: string, required: readonly string[]): string[] {
  const problems: string[] = [];
  for (const folder of messageFolders(root)) {
    const sources = readLocales(folder);
    const label = folder.slice(root.length + 1).replaceAll("\\", "/");
    for (const locale of required) {
      if (!(locale in sources)) problems.push(`${label}: missing ${locale}.json`);
    }
    for (const problem of compareLocales(sources)) problems.push(`${label}: ${problem}`);
  }
  return problems;
}
