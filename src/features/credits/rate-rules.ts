/**
 * The choices of the editor of the rates (`GET /ai_credit_rate/options`): the providers Tenshi knows and, for each one, the
 * models the AI settings of the app use (`configured`) and the ones that already have a rate. Pure, so the dialog and its
 * tests read the same lists.
 */

/** "Any provider" or "any model" in a rate, as the backend stores it; the screen says it in words. */
export const ANY_RATE = "*";

/** The choice "Another model" of the list of models: a model the lists do not have yet is written by hand. */
export const OTHER_MODEL = "\u0000other";

export interface RateOption {
  provider: string;
  configured: boolean;
  models: readonly { model: string; configured: boolean }[];
}

/**
 * The models to choose for [provider]: its own, or every model of every provider for "any provider" (each one once, the
 * configured first, as the backend sorts them).
 */
export function modelsOfRate(
  options: readonly RateOption[],
  provider: string,
): { model: string; configured: boolean }[] {
  const chosen =
    provider === ANY_RATE ? options : options.filter((option) => option.provider === provider);
  const models = new Map<string, boolean>();
  for (const option of chosen) {
    for (const item of option.models) {
      models.set(item.model, (models.get(item.model) ?? false) || item.configured);
    }
  }
  return [...models]
    .map(([model, configured]) => ({ model, configured }))
    .sort((a, b) => Number(b.configured) - Number(a.configured) || a.model.localeCompare(b.model));
}
