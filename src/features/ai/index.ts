/** The AI of the app (phase 3): what other features draw of it in the browser. The pages are in `server.ts`. */
export { aiNav } from "./nav";
/** The search of Ctrl+K: it leaves a question in the box of the chat, and opens a file to read. */
export { offerQuestion } from "./offered-question";
export { FileReader } from "./components/file-reader";
export type { FileRef } from "./files-rules";
/** The blanks of a task, to schedule it: each one with its control, and the rules that read them. */
export { TaskFields } from "./components/task-fields";
export { blanksOf, readTaskValues } from "./tasks-rules";
export type { TaskField, TaskProblem } from "./tasks-rules";
/** What the AI may use, with its switches: what a person writes to run by itself chooses it too. */
export { KnowledgeSwitches } from "./components/knowledge-switches";
export { KNOWLEDGE_KINDS, askOf, effectiveChoice, isShown, viewForTier } from "./knowledge-rules";
export type { KnowledgeChoice, KnowledgeView } from "./knowledge-rules";
