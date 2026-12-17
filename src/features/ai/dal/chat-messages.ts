import "server-only";
import { z } from "zod";
import type { RunView } from "../agents-rules";
import {
  cardsOf,
  knowledgeOf,
  plainMessage,
  safeUrl,
  tokensOf,
  toolsOf,
  type ChatCitation,
  type ChatMessage,
} from "../chat-rules";

/**
 * The messages of a conversation as the backend sends them (`GET /ai/conversations/{id}`), and what the chat shows of
 * them: the questions, the answers and one card for each run of agents (5b).
 */

const citationWire = z.object({
  n: z.number().int(),
  title: z.string().nullish(),
  source: z.string().nullish(),
  excerpt: z.string().nullish(),
  from_agency: z.boolean().nullish(),
  attachment: z.boolean().nullish(),
  web: z.boolean().nullish(),
  url: z.string().nullish(),
});

export const messageWire = z.object({
  id: z.union([z.number(), z.string()]),
  role: z.string(),
  kind: z.string(),
  content: z.string(),
  credits: z.number().nullish(),
  usage: z
    .object({ input_tokens: z.number().nullish(), output_tokens: z.number().nullish() })
    .nullish(),
  citations: z.array(citationWire).nullish(),
  feedback: z.object({ useful: z.boolean(), reason: z.string().nullish() }).nullish(),
  knowledge: z.array(z.string()).nullish(),
  tools: z.array(z.object({ name: z.string(), status: z.string() })).nullish(),
  cards: z.array(z.unknown()).nullish(),
  run_id: z.string().nullish(),
  unconfirmed: z.boolean().nullish(),
  task: z
    .object({
      title: z.string(),
      values: z.array(z.object({ label: z.string(), value: z.string() })),
    })
    .nullish(),
});

const citationOf = (wire: z.infer<typeof citationWire>): ChatCitation => ({
  n: wire.n,
  title: wire.title ?? null,
  source: wire.source ?? null,
  excerpt: wire.excerpt ?? null,
  fromAgency: wire.from_agency === true,
  attachment: wire.attachment === true,
  web: wire.web === true,
  url: wire.web === true ? safeUrl(wire.url) : null,
});

const idOf = (wire: z.infer<typeof messageWire>): number | null => {
  const id = Number(wire.id);
  return Number.isSafeInteger(id) ? id : null;
};

/** The moments of a run in its conversation: together they are one card (5b), where the first of them is. */
const RUN_KINDS = ["run_pause", "run_decision", "run_error", "run_partial"];

/**
 * The messages of a conversation as the chat shows them: the questions, the answers, and one card for each run of agents
 * that waited, failed or ended before its time ([runs] says how each one is now; a reader of a shared one gets none).
 */
export function messagesOf(
  wires: readonly z.infer<typeof messageWire>[],
  runs: readonly RunView[],
): ChatMessage[] {
  const carded = new Set<string>();
  return wires.flatMap((wire): ChatMessage[] => {
    const runId = wire.run_id ?? null;
    if (runId !== null && RUN_KINDS.includes(wire.kind)) {
      if (carded.has(runId)) return [];
      carded.add(runId);
      const run = runs.find((item) => item.id === runId) ?? null;
      return [{ ...plainMessage("assistant", "", "run"), id: idOf(wire), runId, run }];
    }
    const message = messageOf(wire);
    return message === null ? [] : [message];
  });
}

/** One question or answer (also a stopped one). */
function messageOf(wire: z.infer<typeof messageWire>): ChatMessage | null {
  if (wire.role !== "user" && wire.role !== "assistant") return null;
  const { kind } = wire;
  if (kind !== "message" && kind !== "stopped" && kind !== "asking" && kind !== "note") return null;
  return {
    ...plainMessage(wire.role, wire.content, kind),
    id: idOf(wire),
    credits: wire.credits ?? 0,
    tokens: wire.role === "assistant" ? tokensOf(wire.usage) : null,
    citations: (wire.citations ?? []).map(citationOf),
    feedback:
      wire.feedback === null || wire.feedback === undefined
        ? null
        : { useful: wire.feedback.useful, reason: wire.feedback.reason ?? null },
    knowledge: knowledgeOf(wire.knowledge),
    tools: toolsOf(wire.tools),
    cards: cardsOf(wire.cards),
    unconfirmed: wire.unconfirmed === true,
    runId: wire.run_id ?? null,
    task: wire.task ?? null,
  };
}
