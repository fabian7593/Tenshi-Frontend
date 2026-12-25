import type { ErrorView } from "@/lib/api-error";
import type { Translations } from "@/lib/i18n/translations";

/** The lists of options as the screens of the platform see them. Pure module. */

/** The permissions of the lists (only the super admin holds them; the backend checks them again on every call). */
export const LIST_PERMISSIONS = {
  read: "unit_dynamic_central.get_all",
  create: "unit_dynamic_central.create",
  update: "unit_dynamic_central.update",
  remove: "unit_dynamic_central.delete",
} as const;

export const OPTION_NAME_MAX = 100;
export const OPTION_DESCRIPTION_MAX = 400;

/** The type of a list is its address; it is never written on the screen. */
export const isListType = (type: unknown): type is string =>
  typeof type === "string" && /^[\w.-]{1,100}$/.test(type);

export interface PlatformList {
  type: string;
  /** In the language of the reader. */
  name: string;
  description: string | null;
  /** How many options it has now. */
  items: number;
  /** `false`: no form uses it. */
  used: boolean;
}

/** One option in the editor: `name` is the original one, and the other languages are in `translations`. */
export interface EditableOption {
  id: number;
  name: string;
  description: string | null;
  translations: Translations;
}

/** What an action answers: done, or why not, as codes. */
export type ListState = { ok: true } | { ok?: false; view: ErrorView };

/** `order` with `id` one place up or down; the same one when it is already at that end. */
export function movedBy(order: readonly number[], id: number, step: -1 | 1): readonly number[] {
  const from = order.indexOf(id);
  const other = order[from + step];
  if (from === -1 || other === undefined) return order;
  return order.map((item) => (item === id ? other : item === other ? id : item));
}

/** `options` in the order of `ids`; one that `ids` does not name stays at the end. */
export function inOrder(
  options: readonly EditableOption[],
  ids: readonly number[],
): EditableOption[] {
  const placeOf = (option: EditableOption) => {
    const place = ids.indexOf(option.id);
    return place === -1 ? ids.length : place;
  };
  return [...options].sort((a, b) => placeOf(a) - placeOf(b));
}

const plainName = (name: string): string => name.trim().toLocaleLowerCase();

/** Another option of the list is already called so: two equal names would be impossible to tell apart. */
export const isNameTaken = (
  options: readonly EditableOption[],
  name: string,
  own: number | null,
): boolean =>
  options.some((option) => option.id !== own && plainName(option.name) === plainName(name));
