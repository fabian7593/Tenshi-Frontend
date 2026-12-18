import { readKept, type VersionText } from "./text-rules";

/**
 * What a person is writing in a version, kept in their tab (`sessionStorage`) until it is saved or thrown away: a
 * reload, a wrong click or a connection that fails never loses it. The slot has the person in it, so another account in
 * the same tab never sees it. A browser that refuses the storage simply forgets.
 */
export const slotOf = (person: string, key: string, draft: number | null): string =>
  `tenshi.prompt:${person}:${key}:${draft === null ? "new" : String(draft)}`;

function inTab<T>(work: (storage: Storage) => T, otherwise: T): T {
  try {
    return work(window.sessionStorage);
  } catch {
    return otherwise;
  }
}

export const keptText = (slot: string): VersionText | null =>
  inTab((storage) => readKept(storage.getItem(slot)), null);

export const keepText = (slot: string, text: VersionText): void => {
  inTab((storage) => {
    storage.setItem(slot, JSON.stringify(text));
  }, undefined);
};

export const forgetText = (slot: string): void => {
  inTab((storage) => {
    storage.removeItem(slot);
  }, undefined);
};
