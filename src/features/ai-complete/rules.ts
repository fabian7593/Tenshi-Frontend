/**
 * "Complete with AI" in a form: what may be sent, what a proposal brings and what a person decides about each field. Pure:
 * the browser and the server use it. What the AI proposes is data: it is read against the fields of the form, and nothing
 * else in it is kept.
 */

/** The most the backend reads of what a person describes. */
export const DESCRIPTION_MAX = 4000;

export type AiFieldType =
  "text" | "long_text" | "number" | "integer" | "boolean" | "date" | "choice" | "list";

export interface AiField {
  /** The name of the field in the body of the form. */
  name: string;
  type: AiFieldType;
  /** One text per language of the app. */
  translatable: boolean;
  /** The values of a `choice`. */
  options: readonly string[];
  maxLength: number | null;
}

/** A form the AI may fill, as it is registered in the backend. */
export interface AiForm {
  key: string;
  /** Whether it spends the credits of who fills it. A form of the platform does not: the platform pays its AI. */
  charged: boolean;
  fields: readonly AiField[];
  /** The languages of a translatable field, the main one first. */
  languages: readonly string[];
}

/** One text per language. */
export type AiTexts = Readonly<Record<string, string>>;
export type AiValue = string | number | boolean | readonly string[] | AiTexts;
/** The value of each field, by its name. */
export type AiValues = Readonly<Record<string, AiValue>>;

/** What a page gives its form: the form, or why there is no button. `null`: nothing is said. */
export type AiOffer =
  /** `paid`: here the AI uses credits. */
  { kind: "on"; form: AiForm; paid: boolean } | { kind: "not_in_plan" } | null;

export const isTexts = (value: unknown): value is AiTexts =>
  typeof value === "object" && value !== null && !Array.isArray(value);

const DATE = /^\d{4}-\d{2}-\d{2}$/;

const fits = (field: AiField, text: string): boolean =>
  text.trim() !== "" && (field.maxLength === null || text.length <= field.maxLength);

/** A value of one field as the form could have it, or `null` when it is empty or it is not one. */
function readValue(field: AiField, value: unknown, languages: readonly string[]): AiValue | null {
  if (field.translatable) {
    if (!isTexts(value)) return null;
    const texts = languages.flatMap((language) => {
      const text: unknown = value[language];
      return typeof text === "string" && fits(field, text) ? [[language, text]] : [];
    });
    return texts.length === 0 ? null : (Object.fromEntries(texts) as AiTexts);
  }
  switch (field.type) {
    case "number":
      return typeof value === "number" && Number.isFinite(value) ? value : null;
    case "integer":
      return Number.isInteger(value) ? (value as number) : null;
    case "boolean":
      return typeof value === "boolean" ? value : null;
    case "list": {
      if (!Array.isArray(value)) return null;
      const items = value.filter(
        (item): item is string => typeof item === "string" && fits(field, item),
      );
      return items.length === 0 ? null : items;
    }
    case "choice":
      return typeof value === "string" && field.options.includes(value) ? value : null;
    case "date":
      return typeof value === "string" && DATE.test(value) ? value : null;
    default:
      return typeof value === "string" && fits(field, value) ? value : null;
  }
}

/** Only the fields of the form, each one with a value it could have: what is sent, and what a proposal may bring. */
export function readValues(form: AiForm, values: Readonly<Record<string, unknown>>): AiValues {
  return Object.fromEntries(
    form.fields.flatMap((field) => {
      const value = readValue(field, values[field.name], form.languages);
      return value === null ? [] : [[field.name, value]];
    }),
  );
}

const same = (a: AiValue | undefined, b: AiValue): boolean =>
  JSON.stringify(a) === JSON.stringify(b);

/** What the proposal changes: a value equal to the one written is not a suggestion. */
export function suggestionsOf(proposal: AiValues, current: AiValues): AiValues {
  return Object.fromEntries(
    Object.entries(proposal).flatMap(([name, value]): [string, AiValue][] => {
      const now = current[name];
      if (!isTexts(value)) return same(now, value) ? [] : [[name, value]];
      const texts = Object.entries(value).filter(
        ([language, text]) => !(isTexts(now) && now[language] === text),
      );
      return texts.length === 0 ? [] : [[name, Object.fromEntries(texts)]];
    }),
  );
}

/** The suggestions without one field, or without one language of it (the person wrote that one). */
export function without(suggestions: AiValues, name: string, language?: string): AiValues {
  const value = suggestions[name];
  if (value === undefined) return suggestions;
  const rest = Object.fromEntries(Object.entries(suggestions).filter(([key]) => key !== name));
  if (language === undefined || !isTexts(value)) return rest;
  const texts = Object.entries(value).filter(([key]) => key !== language);
  return texts.length === 0 ? rest : { ...suggestions, [name]: Object.fromEntries(texts) };
}

/** The suggested value of a field, in [language] when it has one text per language. */
export function suggestedIn(
  suggestions: AiValues,
  name: string,
  language?: string,
): Exclude<AiValue, AiTexts> | undefined {
  const value = suggestions[name];
  if (!isTexts(value)) return value;
  return language === undefined ? undefined : value[language];
}

/** The fields with a suggestion, in the order of the form. */
export const pendingFields = (form: AiForm | null, suggestions: AiValues): string[] =>
  (form?.fields ?? []).map((field) => field.name).filter((name) => suggestions[name] !== undefined);
