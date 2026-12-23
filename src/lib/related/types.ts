/** Where the rows that a foreign key can point to come from (`x-relation` of the contract). */
export interface RelatedSource {
  /** The list of that table, with the list conventions (`q`, `page`, `size`). */
  list: string;
  /** One row by id; `null` when the backend has no such operation. */
  get: string | null;
  /** The field a person knows a row by (`name`). */
  label: string;
  permission: string;
}

export type RelatedSources = Readonly<Record<string, RelatedSource>>;

/** One row to choose: its id, and the text a person reads. */
export interface RelatedOption {
  value: string;
  label: string;
}

/** By field and by id: the name of each row (`names.service_id["3"]` is "Haircut"). */
export type RelatedNames = Readonly<Record<string, Readonly<Record<string, string>>>>;
export type RelatedChoices = Readonly<Record<string, readonly RelatedOption[]>>;
