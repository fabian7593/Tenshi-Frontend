import { DEFAULT_LOCALE, type Locale } from "./locale";

export type Messages = { [key: string]: string | Messages };

/** Loads the texts of one locale from the base file and from every feature (the generator adds the features). */
type Loader = () => Promise<Messages>;

const baseLoaders: Record<Locale, Loader> = {
  en: async () => (await import("../../messages/en.json")).default,
  es: async () => (await import("../../messages/es.json")).default,
};

/** Feature loaders, one list per locale. Phase 1c writes them; each file is `features/<module>/messages/<locale>.json`. */
export const featureLoaders: Record<Locale, readonly Loader[]> = { en: [], es: [] };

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

/** `extra`: the loaders of the features of the application (`src/messages/features.ts`). */
export async function loadMessages(
  locale: Locale,
  extra: readonly Loader[] = [],
): Promise<Messages> {
  const loaders = [baseLoaders[locale], ...featureLoaders[locale], ...extra];
  return mergeMessages(await Promise.all(loaders.map((load) => load())));
}

export { DEFAULT_LOCALE };
