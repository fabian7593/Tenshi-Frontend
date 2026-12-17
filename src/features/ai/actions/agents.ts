"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { errorViewOf, type ErrorView } from "@/lib/api-error";
import { can, hasModule } from "@/lib/session";
import { requireContext } from "@/features/auth/server";
import {
  AGENT_NAME,
  ANSWER_MAX,
  CHANGES_MAX,
  RUN_ID,
  readAgentForm,
  type FieldProblem,
  type RunView,
} from "../agents-rules";
import {
  actOnRun,
  getAgentCatalog,
  getRun,
  outOfBoundsMessage,
  sameRunOf,
  startRun,
  type RunDecision,
} from "../dal/agents";

/** What starting an agent answers: the run (the screen opens it), the fields to fix, or why not. */
export type StartState =
  | { ok: true; id: string }
  | { ok?: false; problems: Record<string, FieldProblem> }
  /** [message]: the company's own message when the rules stopped the task (`out_of_bounds`). */
  | { ok?: false; view: ErrorView; message?: string }
  /** [same]: the run that does this same work now; the person opens it or starts another one ([again]). */
  | { ok?: false; same: string };

/** What a decision on a run answers: the run as it is now, or why not. */
export type RunState = { ok: true; run: RunView } | { ok?: false; view: ErrorView };

const FORBIDDEN: ErrorView = { kind: "forbidden" };
const INVALID: ErrorView = { kind: "refused" };

const startSchema = z.object({
  agent: z.string().regex(AGENT_NAME),
  values: z.record(z.string().max(64), z.string().max(50_000)),
  cap: z.number().int().min(1).max(2_147_483_647).nullable(),
  again: z.boolean().default(false),
  uses: z
    .object({ sources: z.boolean(), general: z.boolean(), web: z.boolean() })
    .partial()
    .strict()
    .default({}),
});

const decisionSchema = z.union([
  z.object({ approve: z.boolean() }).strict(),
  z
    .object({ approve: z.literal(false), changes: z.string().trim().min(1).max(CHANGES_MAX) })
    .strict(),
  z.object({ answer: z.string().trim().min(1).max(ANSWER_MAX) }).strict(),
  z.object({ max_credits: z.number().int().min(1).max(2_147_483_647) }).strict(),
  z.object({}).strict(),
]);

/**
 * Step 5: starts [agent] with what the person wrote in its form and the cap of this run (`null`: the default). The
 * form is checked against the catalog first (the backend checks it again); the rules of the company may stop it.
 */
export async function startAgentAction(request: unknown): Promise<StartState> {
  const { session, context } = await requireContext();
  if (!hasModule(context, "ai") || !can(context, "ai.create")) return { view: FORBIDDEN };
  const parsed = startSchema.safeParse(request);
  if (!parsed.success) return { view: INVALID };
  const catalog = await getAgentCatalog(session);
  if (!catalog.ok) return { view: errorViewOf(catalog.error) };
  const agent = catalog.value.agents.find((item) => item.name === parsed.data.agent);
  if (agent === undefined) return { view: { kind: "notFound" } };
  if (parsed.data.cap !== null && parsed.data.cap > catalog.value.maxCredits.max)
    return { view: INVALID };
  const { input, problems } = readAgentForm(agent.fields, parsed.data.values);
  if (Object.keys(problems).length > 0) return { problems };
  const { cap, again, uses } = parsed.data;
  const result = await startRun(session, agent.name, input, cap, again, uses);
  if (!result.ok) {
    const same = sameRunOf(result.error);
    if (same !== undefined) return { same };
    const message = outOfBoundsMessage(result.error);
    return message === undefined
      ? { view: errorViewOf(result.error) }
      : { view: errorViewOf(result.error), message };
  }
  revalidatePath("/ai/runs");
  return { ok: true, id: result.value.id };
}

async function act(
  id: unknown,
  action: "continue" | "close" | "cancel" | "retry",
  decision: RunDecision = {},
): Promise<RunState> {
  const { session, context } = await requireContext();
  if (!hasModule(context, "ai") || !can(context, "ai.update")) return { view: FORBIDDEN };
  if (typeof id !== "string" || !RUN_ID.test(id)) return { view: INVALID };
  const result = await actOnRun(session, id, action, decision);
  if (!result.ok) return { view: errorViewOf(result.error) };
  revalidatePath("/ai/runs");
  return { ok: true, run: result.value };
}

/** A paused run goes on: approving a call, rejecting it or asking for a change in it, with an answer or a higher cap. */
export async function continueRunAction(id: unknown, decision: unknown): Promise<RunState> {
  const parsed = decisionSchema.safeParse(decision);
  if (!parsed.success) return { view: INVALID };
  return act(id, "continue", parsed.data);
}

/** A paused run ends here with what it did. */
export async function closeRunAction(id: unknown): Promise<RunState> {
  return act(id, "close");
}

/** A run ends with what it did (a running one at its next step). */
export async function cancelRunAction(id: unknown): Promise<RunState> {
  return act(id, "cancel");
}

/** A failed run goes again from its last step: what it did is not done nor charged again. */
export async function retryRunAction(id: unknown): Promise<RunState> {
  return act(id, "retry");
}

/** The run as it is now (the live screen reads it when its stream ends with an error). */
export async function readRunAction(id: unknown): Promise<RunState> {
  const { session, context } = await requireContext();
  if (!hasModule(context, "ai") || !can(context, "ai.get_by_id")) return { view: FORBIDDEN };
  if (typeof id !== "string" || !RUN_ID.test(id)) return { view: INVALID };
  const result = await getRun(session, id);
  return result.ok ? { ok: true, run: result.value } : { view: errorViewOf(result.error) };
}
