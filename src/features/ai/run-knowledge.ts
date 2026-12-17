/**
 * 3.1.27, what an agent may look in: the files of the company, what the model knows and the web. Each agent of the catalog
 * says which ones it takes; the company decides the ones that are open, and the person turns them on before starting. The
 * app is not one of them: an agent works in it or it does not, always with the permissions of the person.
 */

import type { AgentView } from "./agents-rules";
import {
  KNOWLEDGE_KINDS,
  isOpen,
  isShown,
  type KnowledgeChoice,
  type KnowledgeView,
} from "./knowledge-rules";

export const RUN_KINDS = ["sources", "general", "web"] as const;
export type RunKind = (typeof RUN_KINDS)[number];

/** The known ones of what the backend says; another kind is left out. */
export const runKindsOf = (names: readonly string[]): RunKind[] =>
  RUN_KINDS.filter((kind) => names.includes(kind));

type Agent = Pick<AgentView, "knowledge" | "usesApp">;

/** The ones the form of [agent] offers: the ones it takes and this company has. */
export const shownKinds = (view: KnowledgeView, agent: Agent): RunKind[] =>
  agent.knowledge.filter((kind) => isShown(view.rules[kind]));

/**
 * How the form starts: as the company says. An agent that does not work in the app needs something to answer with, so its
 * first open kind is turned on when nothing is (never the web, which costs).
 */
export function startChoice(view: KnowledgeView, agent: Agent): KnowledgeChoice {
  const choice: KnowledgeChoice = {
    sources: false,
    general: false,
    web: false,
    app: agent.usesApp,
  };
  for (const kind of shownKinds(view, agent)) choice[kind] = view.rules[kind].value;
  if (!KNOWLEDGE_KINDS.some((kind) => choice[kind])) {
    const first = agent.knowledge.find((kind) => kind !== "web" && isOpen(view.rules[kind]));
    if (first !== undefined) choice[first] = true;
  }
  return choice;
}

/** What is sent: only what the person may choose (a value against a lock is refused). */
export const runAsk = (
  view: KnowledgeView,
  agent: Agent,
  choice: KnowledgeChoice,
): Partial<Record<RunKind, boolean>> =>
  Object.fromEntries(
    agent.knowledge.filter((kind) => isOpen(view.rules[kind])).map((kind) => [kind, choice[kind]]),
  );
