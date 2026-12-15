import "server-only";
import { z } from "zod";
import { envelope, listEnvelope, ok, tenshi } from "@/lib/tenshi";
import { errorViewOf } from "@/lib/api-error";
import type { ApiError, Result } from "@/lib/tenshi";
import type { SessionData } from "@/lib/session/payload";
import {
  FIELD_KINDS,
  RUN_STATES,
  type AgentCatalog,
  type PauseReason,
  type RunPage,
  type RunStepView,
  type RunView,
} from "../agents-rules";

/**
 * Step 5, the agents (backend 3.1.22): the catalog (`GET /ai/agents`), the runs of the person (`GET /ai/runs`, `GET
 * /ai/runs/:id`), start one (`POST /ai/runs`, with its cap), decide on a paused one (`continue`, `close`), stop one
 * (`cancel`), retry a failed one (`retry`) and follow one live (`GET /ai/runs/:id/events`, Server-Sent Events).
 */

const catalogWire = z.object({
  agents: z.array(
    z.object({
      name: z.string(),
      title: z.string(),
      description: z.string(),
      fields: z.array(
        z.object({
          name: z.string(),
          kind: z.enum(FIELD_KINDS),
          required: z.boolean(),
          label: z.string(),
          placeholder: z.string().nullish(),
          max: z.number().nullish(),
          min: z.number().nullish(),
          choices: z.array(z.string()).nullish(),
        }),
      ),
      estimate_credits: z.number(),
      uses_app: z.boolean(),
      asks_approval: z.boolean(),
    }),
  ),
  max_credits: z.object({ default: z.number().nullish(), max: z.number() }),
});

const stepWire = z.object({
  index: z.number(),
  agent: z.string(),
  kind: z.string(),
  status: z.string(),
  summary: z.string().nullish(),
  credits: z.number().nullish(),
  tool_calls: z.array(z.object({ name: z.string(), status: z.string() })).nullish(),
});

const pauseWire = z.object({
  reason: z.string(),
  message: z.string(),
  detail: z.record(z.string(), z.unknown()).nullish(),
});

const runWire = z.object({
  id: z.string(),
  name: z.string(),
  status: z.enum(RUN_STATES),
  pause: pauseWire.nullish(),
  is_partial: z.boolean().nullish(),
  close_reason: z.string().nullish(),
  cancel_requested: z.boolean().nullish(),
  output: z.string().nullish(),
  output_preview: z.string().nullish(),
  error_message: z.string().nullish(),
  steps_count: z.number().nullish(),
  max_credits: z.number().nullish(),
  credits: z.number().nullish(),
  created_date: z.string(),
  finished_date: z.string().nullish(),
  steps: z.array(stepWire).nullish(),
});

const PAUSE_REASONS: readonly PauseReason[] = ["budget", "approval", "user", "limit", "stalled"];

/** One step as the screens use it (the events of the stream carry the same shape). */
export function stepOf(wire: z.infer<typeof stepWire>): RunStepView {
  return {
    index: wire.index,
    agent: wire.agent,
    kind: wire.kind,
    status: wire.status,
    summary: wire.summary ?? null,
    credits: wire.credits ?? 0,
    tools: (wire.tool_calls ?? []).map((call) => ({ name: call.name, status: call.status })),
  };
}

/** One run as the screens use it (the event `done` and `pause` of the stream carry the same shape). */
export function runOf(wire: z.infer<typeof runWire>): RunView {
  const reason = wire.pause?.reason as PauseReason | undefined;
  return {
    id: wire.id,
    name: wire.name,
    status: wire.status,
    pause:
      wire.pause && reason !== undefined && PAUSE_REASONS.includes(reason)
        ? { reason, message: wire.pause.message, detail: wire.pause.detail ?? {} }
        : null,
    isPartial: wire.is_partial ?? false,
    closeReason: wire.close_reason ?? null,
    cancelRequested: wire.cancel_requested ?? false,
    output: wire.output ?? null,
    outputPreview: wire.output_preview ?? null,
    error: wire.error_message ?? null,
    stepsCount: wire.steps_count ?? 0,
    maxCredits: wire.max_credits ?? null,
    credits: wire.credits ?? 0,
    createdDate: wire.created_date,
    finishedDate: wire.finished_date ?? null,
    steps: (wire.steps ?? []).map(stepOf),
  };
}

/** The shapes of the events of the stream, for the route of the web that reads them. */
export const runEventWire = { step: stepWire, run: runWire };

/** `GET /ai/agents`: the agents the person may start, in their language. */
export async function getAgentCatalog(
  session: SessionData,
): Promise<Result<AgentCatalog, ApiError>> {
  const result = await tenshi().request({
    path: "/ai/agents",
    accessToken: session.at,
    schema: envelope(catalogWire),
  });
  if (!result.ok) return result;
  const wire = result.value.data;
  return ok({
    agents: wire.agents.map((agent) => ({
      name: agent.name,
      title: agent.title,
      description: agent.description,
      fields: agent.fields.map((field) => ({
        name: field.name,
        kind: field.kind,
        required: field.required,
        label: field.label,
        placeholder: field.placeholder ?? null,
        max: field.max ?? null,
        min: field.min ?? null,
        choices: field.choices ?? null,
      })),
      estimateCredits: agent.estimate_credits,
      usesApp: agent.uses_app,
      asksApproval: agent.asks_approval,
    })),
    maxCredits: { default: wire.max_credits.default ?? null, max: wire.max_credits.max },
  });
}

/** `GET /ai/runs`: the runs of the person, the newest first. */
export async function listRuns(
  session: SessionData,
  size: number,
): Promise<Result<RunPage, ApiError>> {
  const result = await tenshi().request({
    path: "/ai/runs",
    query: { page: 1, size },
    accessToken: session.at,
    schema: listEnvelope(runWire),
  });
  if (!result.ok) return result;
  const rows = result.value.data.map(runOf);
  return ok({ rows, total: result.value.pagination?.total ?? rows.length });
}

const pathOf = (id: string) => `/ai/runs/${encodeURIComponent(id)}`;

/** `GET /ai/runs/:id`: one run with its steps. */
export async function getRun(session: SessionData, id: string): Promise<Result<RunView, ApiError>> {
  const result = await tenshi().request({
    path: pathOf(id),
    accessToken: session.at,
    schema: envelope(runWire),
  });
  return result.ok ? ok(runOf(result.value.data)) : result;
}

/** `POST /ai/runs`: starts [agent] with [input] and its cap (`null`: the default of the platform). */
export async function startRun(
  session: SessionData,
  agent: string,
  input: Record<string, string | number>,
  maxCredits: number | null,
): Promise<Result<RunView, ApiError>> {
  const result = await tenshi().request({
    method: "POST",
    path: "/ai/runs",
    accessToken: session.at,
    body: { agent, input, ...(maxCredits === null ? {} : { max_credits: maxCredits }) },
    schema: envelope(runWire),
  });
  return result.ok ? ok(runOf(result.value.data)) : result;
}

/**
 * The message of the company when its rules stopped a task before it started (422 `out_of_bounds`, in `data.message`):
 * the backend writes it in the language of the person. Anything else: nothing.
 */
export function outOfBoundsMessage(error: ApiError): string | undefined {
  if (error.kind !== "http" || error.status !== 422) return undefined;
  if (errorViewOf(error).reason !== "out_of_bounds") return undefined;
  // The message of the company comes in data.message (the status says only "Unprocessable Entity")
  const parsed = OUT_OF_BOUNDS.safeParse(error.body);
  return parsed.success ? parsed.data.data.message : undefined;
}

const OUT_OF_BOUNDS = z.object({ data: z.object({ message: z.string().min(1).max(2000) }) });

/** What a paused run needs to go on: an approval, an answer or a higher cap. */
export type RunDecision =
  { approve: boolean } | { answer: string } | { max_credits: number } | Record<string, never>;

/** `POST /ai/runs/:id/continue`, `/close`, `/cancel` or `/retry`. */
export async function actOnRun(
  session: SessionData,
  id: string,
  action: "continue" | "close" | "cancel" | "retry",
  decision: RunDecision = {},
): Promise<Result<RunView, ApiError>> {
  const result = await tenshi().request({
    method: "POST",
    path: `${pathOf(id)}/${action}`,
    accessToken: session.at,
    body: action === "continue" ? decision : {},
    schema: envelope(runWire),
  });
  return result.ok ? ok(runOf(result.value.data)) : result;
}

/** The first piece of the events may take a while (the run is queued): the web waits this long for the headers. */
const FIRST_PIECE_MS = 30_000;

/** `GET /ai/runs/:id/events?after=`: the progress of a run as it comes (the web passes it on to the browser). */
export async function openRunEvents(
  session: SessionData,
  id: string,
  after: number | null,
  signal: AbortSignal,
): Promise<Result<ReadableStream<Uint8Array>, ApiError>> {
  const result = await tenshi().request({
    path: `${pathOf(id)}/events`,
    ...(after === null ? {} : { query: { after } }),
    accessToken: session.at,
    stream: true,
    timeoutMs: FIRST_PIECE_MS,
    signal,
  });
  return result.ok ? ok((result.value as { body: ReadableStream<Uint8Array> }).body) : result;
}
