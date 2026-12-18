/**
 * Step 8, what a person picks in the chat. The backend says which of the two it is (`AI.CHAT.PICKER`): a level of AI, or a
 * model with what it costs. The chat carries one text, `standard` or `model:<id>`, and only the last step before the
 * backend tells them apart. Pure.
 */

/** A level of AI and whether this company may use it now (`GET /ai/tiers`). */
export interface LevelState {
  tier: string;
  available: boolean;
}

/** A model a person may pick, with what it costs next to the first one (1 = the same; `null` when nobody knows). */
export interface ModelView {
  id: string;
  name: string;
  multiplier: number | null;
  available: boolean;
  /** It may work in the app; one that may not only talks. */
  app: boolean;
}

/** One choice of the picker; a level has no name here (the screen writes it in the language of the person). */
export interface PickOption {
  value: string;
  name: string | null;
  multiplier: number | null;
}

const LEVELS = ["standard", "advanced"];
const MODEL = "model:";

/** What a screen may send as a pick: a level, or the id of a model (the backend decides whether it is one of its list). */
export const PICK = /^(standard|advanced|model:[^\s:]{1,94})$/;

/** The body (or the query) of a pick for the backend. */
export const pickBody = (pick: string): { tier: string } | { model: string } =>
  pick.startsWith(MODEL) ? { model: pick.slice(MODEL.length) } : { tier: pick };

/** The choices of the chat: the models that can be used now when the app shows them, else the levels; never empty. */
export function pickOptions(
  levels: readonly LevelState[],
  models: readonly ModelView[] | null,
): PickOption[] {
  const usable = (models ?? []).filter((model) => model.available);
  if (usable.length > 0)
    return usable.map(({ id, name, multiplier }) => ({ value: MODEL + id, name, multiplier }));
  const open = LEVELS.filter((level) =>
    levels.some((item) => item.tier === level && item.available),
  );
  return (open.length === 0 ? ["standard"] : open).map((value) => ({
    value,
    name: null,
    multiplier: null,
  }));
}

/** Which models may work in the app, as the levels say it (`appTiers` of what the AI uses). */
export const appOfModels = (models: readonly ModelView[] | null): Record<string, boolean> =>
  Object.fromEntries((models ?? []).map((model) => [MODEL + model.id, model.app]));
