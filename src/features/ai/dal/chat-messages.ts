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
  document_id: z.union([z.number(), z.string()]).nullish(),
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
  /** Phase 4: what the memory kept with this answer (only for its owner). */
  remembered: z.array(z.object({ id: z.number(), text: z.string() })).nullish(),
  task: z
    .object({
      title: z.string(),
      values: z.array(z.object({ label: z.string(), value: z.string() })),
    })
    .nullish(),
});

/**
 * Who reads a conversation. An answer keeps the passage of the file it cites, also of one attached to the conversation of
 * another person, which nobody else may open: that passage never leaves the server (the same in the copy of a shared
 * one, where the file does not go). What the answers cost is of who paid them.
 */
export interface Reader {
  mine: boolean;
  /** The files attached to this conversation now: the only ones whose passage is shown. */
  attached: ReadonlySet<string>;
}

type MessageWire = z.infer<typeof messageWire>;

/** Whether an answer cites a file attached to a conversation: then the passages need to know which ones are here. */
export const citesAttachments = (wires: readonly MessageWire[]): boolean =>
  wires.some((wire) => wire.citations?.some((citation) => citation.attachment === true) === true);

const mayOpen = (wire: z.infer<typeof citationWire>, reader: Reader): boolean =>
  wire.attachment !== true || (reader.mine && reader.attached.has(String(wire.document_id)));

const citationOf = (wire: z.infer<typeof citationWire>, reader: Reader): ChatCitation => ({
  n: wire.n,
  title: wire.title ?? null,
  source: wire.source ?? null,
  excerpt: mayOpen(wire, reader) ? (wire.excerpt ?? null) : null,
  fromAgency: wire.from_agency === true,
  attachment: wire.attachment === true,
  web: wire.web === true,
  url: wire.web === true ? safeUrl(wire.url) : null,
});

const idOf = (wire: MessageWire): number | null => {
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
  wires: readonly MessageWire[],
  runs: readonly RunView[],
  reader: Reader,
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
    const message = messageOf(wire, reader);
    return message === null ? [] : [message];
  });
}

/** Phase 4: what the memory kept with an answer, drawn under it after a reload as it was live ("Remembered: …"). */
function keptOf(wire: MessageWire): ChatMessage["memory"] {
  const saved = (wire.remembered ?? []).map(({ id, text }) => ({ id, text }));
  return saved.length === 0
    ? null
    : { active: true, saved, refused: null, pending: false, credits: 0 };
}

/** One question or answer (also a stopped one). */
function messageOf(wire: MessageWire, reader: Reader): ChatMessage | null {
  if (wire.role !== "user" && wire.role !== "assistant") return null;
  const { kind } = wire;
  if (kind !== "message" && kind !== "stopped" && kind !== "asking" && kind !== "note") return null;
  return {
    ...plainMessage(wire.role, wire.content, kind),
    id: idOf(wire),
    credits: reader.mine ? (wire.credits ?? 0) : 0,
    tokens: reader.mine && wire.role === "assistant" ? tokensOf(wire.usage) : null,
    citations: (wire.citations ?? []).map((citation) => citationOf(citation, reader)),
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
    memory: keptOf(wire),
  };
}
