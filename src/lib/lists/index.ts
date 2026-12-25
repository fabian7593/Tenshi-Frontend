/**
 * The options of a field that the platform edits (`x-list` of the contract): the kind of a pet, the source of a lead. The row
 * keeps a code; a person only reads the name. Pure module: the server reads the lists, the browser draws them.
 */

/** One option: the code the row keeps, and the name people read, in their language. */
export interface ListOption {
  value: string;
  label: string;
  /**
   * `active`: forms offer it. `removed`: forms no longer offer it, and what has it keeps its name. `unknown`: a row has it and
   * nobody can say what it is called (the lists are off, or did not answer).
   */
  state: "active" | "removed" | "unknown";
}

export interface FieldList {
  /** `false`: the options could not be read. The screen still opens, and says it. */
  ready: boolean;
  /** In the order of the platform, the removed ones too. */
  options: readonly ListOption[];
}

/** By field: the list it takes its options from (`{ kind: "PET_KIND" }`). */
export type ListSources = Readonly<Record<string, string>>;
export type FieldLists = Readonly<Record<string, FieldList>>;

/** The name of the option a row has; empty when it has none. */
export function nameIn(list: FieldList | undefined, code: string | null | undefined): string {
  if (code === null || code === undefined || code === "") return "";
  return list?.options.find((option) => option.value === code)?.label ?? "";
}

/** What a form offers: the active options, and the one the row already has even if it was removed. */
export const offeredIn = (list: FieldList, current: string): ListOption[] =>
  list.options.filter((option) => option.state === "active" || option.value === current);

/** What a filter offers: the removed options too, because there are rows that have them. */
export const filterOptions = (
  list: FieldList | undefined,
  current: string | undefined,
): ListOption[] =>
  (list?.options ?? []).filter((option) => option.state !== "unknown" || option.value === current);
