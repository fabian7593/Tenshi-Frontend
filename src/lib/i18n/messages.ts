import type { Language } from "./languages";

export type Messages = { [key: string]: string | Messages };

/** Loads the texts of one file. Each language loads only its own files. */
type Loader = () => Promise<Messages>;

/** The texts shared by every screen: `src/messages/<locale>.json`. */
const baseLoaders: Record<Language, Loader> = {
  en: async () => (await import("../../messages/en.json")).default,
  es: async () => (await import("../../messages/es.json")).default,
  "pt-BR": async () => (await import("../../messages/pt-BR.json")).default,
  "zh-CN": async () => (await import("../../messages/zh-CN.json")).default,
  ja: async () => (await import("../../messages/ja.json")).default,
};

function isBranch(value: string | Messages | undefined): value is Messages {
  return typeof value === "object";
}

/** Merges message trees. The same key in two sources is a mistake: it throws with the key path. */
export function mergeMessages(sources: readonly Messages[], path = ""): Messages {
  const merged: Messages = {};
  for (const source of sources) {
    for (const [key, value] of Object.entries(source)) {
      const here = path === "" ? key : `${path}.${key}`;
      const existing = merged[key];
      if (existing === undefined) {
        merged[key] = value;
      } else if (isBranch(existing) && isBranch(value)) {
        merged[key] = mergeMessages([existing, value], here);
      } else {
        throw new Error(`Message key "${here}" is defined twice`);
      }
    }
  }
  return merged;
}

/** The shared texts plus `features`: the loaders of the features for this language (`src/messages/features.ts`). */
export async function loadMessages(
  locale: Language,
  features: readonly Loader[] = [],
): Promise<Messages> {
  const loaders = [baseLoaders[locale], ...features];
  return mergeMessages(await Promise.all(loaders.map((load) => load())));
}
