import { can } from "@/lib/session";
import type { SessionContext } from "@/lib/session";
import type { TaskWriter } from "./components/task-editor";
import { KNOWLEDGE_KINDS, isOpen, type KnowledgeView } from "./knowledge-rules";
import type { TasksView } from "./tasks-rules";

/** What the editor of the tasks needs of who writes; null when the person may not write any (`ai.create`). */
export function taskWriterOf(
  context: SessionContext,
  view: TasksView,
  knowledge: KnowledgeView | null,
): TaskWriter | null {
  if (!can(context, "ai.create")) return null;
  return {
    canManage: view.canManage,
    canShare: view.canShare,
    roles: view.roles,
    limits: view.limits,
    kinds: KNOWLEDGE_KINDS.filter((kind) => knowledge === null || isOpen(knowledge.rules[kind])),
  };
}
