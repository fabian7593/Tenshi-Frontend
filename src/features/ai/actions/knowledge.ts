"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { errorViewOf, type ErrorView } from "@/lib/api-error";
import { can } from "@/lib/session";
import { requireContext } from "@/features/auth/server";
import { putKnowledge } from "../dal/knowledge";
import {
  APP_LEVELS,
  KNOWLEDGE_MODES,
  type KnowledgePolicy,
  type KnowledgeView,
} from "../knowledge-rules";

/** What saving answers: what the AI may use as the backend has it now, or why not. */
export type KnowledgeState =
  { ok: true; knowledge: KnowledgeView } | { ok?: false; view: ErrorView };

const FORBIDDEN: ErrorView = { kind: "forbidden" };
const INVALID: ErrorView = { kind: "refused" };

const ruleSchema = z.object({ mode: z.enum(KNOWLEDGE_MODES), default: z.boolean() });
const policySchema = z.object({
  sources: ruleSchema,
  general: ruleSchema,
  web: ruleSchema,
  app: ruleSchema.extend({ level: z.enum(APP_LEVELS) }),
});

/**
 * 4c: saves what the AI may use in the company entered (`ai.knowledge`). The backend refuses a kind that does not exist
 * here unless it is off, and a policy that leaves nothing to answer with (`nothing_to_use`).
 */
export async function saveKnowledgeAction(policy: unknown): Promise<KnowledgeState> {
  const { session, context } = await requireContext();
  if (!can(context, "ai.knowledge")) return { view: FORBIDDEN };
  const parsed = policySchema.safeParse(policy);
  if (!parsed.success) return { view: INVALID };
  const result = await putKnowledge(session, parsed.data satisfies KnowledgePolicy);
  if (!result.ok) return { view: errorViewOf(result.error) };
  revalidatePath("/org/ai");
  revalidatePath("/ai/chat", "layout");
  return { ok: true, knowledge: result.value };
}
