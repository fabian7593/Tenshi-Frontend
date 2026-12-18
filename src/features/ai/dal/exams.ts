import "server-only";
import { z } from "zod";
import { envelope, ok, tenshi } from "@/lib/tenshi";
import type { ApiError, Result } from "@/lib/tenshi";
import type { SessionData } from "@/lib/session/payload";
import { CHAT_STATES, MODEL_STATES, type ExaminedModel, type ExamsView } from "../exams-rules";

/**
 * 5b, the exams of the models of the agents (backend 3.1.23): `GET /ai/exams` and `POST /ai/exams`, only the super
 * admin. An exam is a job of the queue: starting one answers the model with its progress. 3.2.5: each model also says
 * whether it may answer in the chat (`chat`), and its exam the result of the part of the chat.
 */

const skillsWire = z.array(z.object({ skill: z.string(), passed: z.number(), total: z.number() }));
const MODES = ["required", "warn", "off"] as const;

const modelWire = z.object({
  profile: z.string(),
  profiles: z.array(z.string()),
  provider: z.string(),
  model: z.string(),
  free: z.boolean(),
  state: z.enum(MODEL_STATES),
  allowed: z.boolean(),
  chat: z.object({ state: z.enum(CHAT_STATES), allowed: z.boolean() }).nullish(),
  exam: z
    .object({
      percent: z.number(),
      passed: z.number(),
      total: z.number(),
      safety_failures: z.number(),
      skills: skillsWire,
      failures: z.array(
        z.object({
          id: z.string(),
          part: z.enum(["chat", "app"]).nullish(),
          skill: z.string(),
          request: z.string(),
          expected: z.string(),
          did: z.string(),
          failed: z.number(),
          asked: z.number(),
        }),
      ),
      chat: z
        .object({
          percent: z.number(),
          passed: z.number(),
          total: z.number(),
          promise_failures: z.number(),
          skills: skillsWire,
        })
        .nullish(),
      finished_date: z.string(),
    })
    .nullish(),
  progress: z.object({ done: z.number(), total: z.number() }).nullish(),
  error: z.object({ message: z.string().nullish() }).nullish(),
  estimate: z.object({ usd: z.number().nullish() }),
});

const viewWire = z.object({
  agents_profile: z.string().nullish(),
  mode: z.enum(MODES),
  min_percent: z.number(),
  chat: z.object({ mode: z.enum(MODES), min_percent: z.number() }).nullish(),
  can_start: z.boolean(),
  models: z.array(modelWire),
});

const modelOf = (wire: z.infer<typeof modelWire>): ExaminedModel => ({
  profile: wire.profile,
  profiles: wire.profiles,
  provider: wire.provider,
  model: wire.model,
  free: wire.free,
  state: wire.state,
  allowed: wire.allowed,
  chat: wire.chat ?? { state: "exempt", allowed: true },
  exam:
    wire.exam === null || wire.exam === undefined
      ? null
      : {
          percent: wire.exam.percent,
          passed: wire.exam.passed,
          total: wire.exam.total,
          safetyFailures: wire.exam.safety_failures,
          skills: wire.exam.skills,
          failures: wire.exam.failures.map((failure) => ({
            ...failure,
            part: failure.part ?? "app",
          })),
          chat:
            wire.exam.chat === null || wire.exam.chat === undefined
              ? null
              : {
                  percent: wire.exam.chat.percent,
                  passed: wire.exam.chat.passed,
                  total: wire.exam.chat.total,
                  promiseFailures: wire.exam.chat.promise_failures,
                  skills: wire.exam.chat.skills,
                },
          finishedAt: wire.exam.finished_date,
        },
  progress: wire.progress ?? null,
  error: wire.error === null || wire.error === undefined ? null : (wire.error.message ?? ""),
  costUsd: wire.estimate.usd ?? null,
});

/** What the exam asks for and the models of the agents, each with its last result. */
export async function getExams(session: SessionData): Promise<Result<ExamsView, ApiError>> {
  const result = await tenshi().request({
    path: "/ai/exams",
    accessToken: session.at,
    schema: envelope(viewWire),
  });
  if (!result.ok) return result;
  const wire = result.value.data;
  return ok({
    agentsProfile: wire.agents_profile ?? null,
    mode: wire.mode,
    minPercent: wire.min_percent,
    chat:
      wire.chat === null || wire.chat === undefined
        ? { mode: "off", minPercent: 0 }
        : { mode: wire.chat.mode, minPercent: wire.chat.min_percent },
    canStart: wire.can_start,
    models: wire.models.map(modelOf),
  });
}

/** Starts the exam of the model of [profile]; answers it with its progress. */
export async function startExam(
  session: SessionData,
  profile: string,
): Promise<Result<ExaminedModel, ApiError>> {
  const result = await tenshi().request({
    method: "POST",
    path: "/ai/exams",
    accessToken: session.at,
    body: { profile },
    schema: envelope(modelWire),
  });
  return result.ok ? ok(modelOf(result.value.data)) : result;
}
