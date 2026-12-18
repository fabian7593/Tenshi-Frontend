/**
 * "Complete with AI" for any form: the state (`useAiComplete`), the button with its panel (`AiComplete`), the mark around a
 * field (`AiField`) and the note beside "Save" (`AiPendingNote`). The page asks for the offer in `server.ts`. How to add it
 * to a form: docs/en/ai-complete.md.
 */
export { AiComplete, AiPendingNote } from "./components/ai-complete";
export { AiField } from "./components/ai-field";
export type { AiLabels } from "./components/ai-review";
export { isTexts } from "./rules";
export type { AiForm, AiOffer, AiValues } from "./rules";
export { useAiComplete } from "./use-ai-complete";
export type { AiCompletion } from "./use-ai-complete";
