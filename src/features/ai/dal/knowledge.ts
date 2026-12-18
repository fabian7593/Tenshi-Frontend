import "server-only";
import { z } from "zod";
import { envelope, ok, tenshi } from "@/lib/tenshi";
import type { ApiError, Result } from "@/lib/tenshi";
import type { SessionData } from "@/lib/session/payload";
import {
  APP_LEVELS,
  KNOWLEDGE_KINDS,
  KNOWLEDGE_MODES,
  UNAVAILABLE_REASONS,
  type KnowledgePolicy,
  type KnowledgeRule,
  type KnowledgeView,
} from "../knowledge-rules";

/**
 * 4c, what the AI may use (backend 3.1.19): `GET /ai/knowledge` (each kind with its mode, default, whether it exists
 * here and whether it is locked) and `PUT /ai/knowledge` (the policy of the company, permission `ai.knowledge`). 5b
 * (backend 3.1.23): the app is one more kind, with what it may do and the levels of AI whose model may use it.
 */

const ruleWire = z.object({
  mode: z.enum(KNOWLEDGE_MODES),
  default: z.boolean(),
  available: z.boolean(),
  unavailable_reason: z.enum(UNAVAILABLE_REASONS).nullish(),
  locked: z.boolean(),
  value: z.boolean(),
});

const viewWire = z.object({
  sources: ruleWire,
  general: ruleWire,
  web: ruleWire,
  app: ruleWire.extend({
    level: z.enum(APP_LEVELS),
    tiers: z.record(z.string(), z.boolean()).nullish(),
  }),
  scope: z.enum(["company", "platform"]),
  custom: z.boolean(),
  can_edit: z.boolean(),
  web_credits: z.number().nullish(),
  files: z.number().nullish(),
  web_source: z.string().nullish(),
  updated_date: z.string().nullish(),
});

const ruleOf = (wire: z.infer<typeof ruleWire>): KnowledgeRule => ({
  mode: wire.mode,
  default: wire.default,
  available: wire.available,
  unavailableReason: wire.unavailable_reason ?? null,
  locked: wire.locked,
  value: wire.value,
});

const viewOf = (wire: z.infer<typeof viewWire>): KnowledgeView => ({
  rules: {
    sources: ruleOf(wire.sources),
    general: ruleOf(wire.general),
    web: ruleOf(wire.web),
    app: ruleOf(wire.app),
  },
  appLevel: wire.app.level,
  appTiers: wire.app.tiers ?? {},
  scope: wire.scope,
  custom: wire.custom,
  canEdit: wire.can_edit,
  webCredits: wire.web_credits ?? 0,
  files: wire.files ?? null,
  webSource: wire.web_source === "wikipedia" ? "wikipedia" : "web",
  updatedAt: wire.updated_date ?? null,
});

/** What the AI may use for me, in the company entered (or on the platform, without companies). */
export async function getKnowledge(session: SessionData): Promise<Result<KnowledgeView, ApiError>> {
  const result = await tenshi().request({
    path: "/ai/knowledge",
    accessToken: session.at,
    schema: envelope(viewWire),
  });
  return result.ok ? ok(viewOf(result.value.data)) : result;
}

/** Saves the policy of the company; answers the view as the backend has it now. */
export async function putKnowledge(
  session: SessionData,
  policy: KnowledgePolicy,
): Promise<Result<KnowledgeView, ApiError>> {
  const body = Object.fromEntries(
    KNOWLEDGE_KINDS.map((kind) => [
      kind,
      {
        mode: policy[kind].mode,
        default: policy[kind].mode === "choice" && policy[kind].default,
        ...(kind === "app" ? { level: policy.app.level } : {}),
      },
    ]),
  );
  const result = await tenshi().request({
    method: "PUT",
    path: "/ai/knowledge",
    body,
    accessToken: session.at,
    schema: envelope(viewWire),
  });
  return result.ok ? ok(viewOf(result.value.data)) : result;
}
