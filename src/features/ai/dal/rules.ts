import "server-only";
import { z } from "zod";
import { envelope, ok, tenshi } from "@/lib/tenshi";
import type { ApiError, Result } from "@/lib/tenshi";
import type { SessionData } from "@/lib/session/payload";
import {
  HARMFUL_LEVELS,
  STOP_RULES,
  type CompanyRules,
  type RulesDraft,
  type RulesView,
  type StopRule,
  type StoppedPage,
} from "../company-rules";

/**
 * 4d, the rules of a company (backend 3.1.21): `GET /ai/rules` (the rules of the company entered, the ones its agency
 * shares, the floor of the platform), `PUT /ai/rules` (permission `ai.rules`) and `GET /ai/rules/stopped` (the questions
 * the rules stopped, never their text).
 */

const topicWire = z.object({ name: z.string(), example: z.string().nullish() });

const rulesWire = z.object({
  business: z.string(),
  competitors: z.array(z.string()),
  only_work: z.boolean(),
  speak_well: z.boolean(),
  forbidden_topics: z.array(topicWire),
  blocked_words: z.array(z.string()),
  no_promises: z.boolean(),
  harmful: z.enum(HARMFUL_LEVELS),
  message: z.string(),
});

const personWire = z.object({ id: z.string(), name: z.string().nullish() }).nullish();

const viewWire = z.object({
  scope: z.enum(["company", "platform"]),
  custom: z.boolean(),
  can_edit: z.boolean(),
  can_see_stopped: z.boolean(),
  rules: rulesWire,
  agency: rulesWire.nullish(),
  platform: z
    .object({ forbidden_topics: z.array(topicWire), blocked_words: z.array(z.string()) })
    .nullish(),
  shared_with_clients: z.boolean().nullish(),
  default_message: z.string(),
  check: z.object({ enabled: z.boolean() }),
  tokens: z.number(),
  limits: z.object({
    business_chars: z.number(),
    message_chars: z.number(),
    competitors: z.number(),
    competitor_chars: z.number(),
    topics: z.number(),
    topic_name_chars: z.number(),
    topic_example_chars: z.number(),
    words: z.number(),
    word_chars: z.number(),
  }),
  updated_by: personWire,
  updated_date: z.string().nullish(),
});

const stoppedWire = z.object({
  days: z.number(),
  total: z.number(),
  by_rule: z.record(z.string(), z.number()),
  items: z.array(
    z.object({
      id: z.string(),
      rule: z.string(),
      detail: z.string().nullish(),
      stage: z.enum(["question", "answer"]),
      date: z.string(),
      person: personWire,
    }),
  ),
});

const topicsOf = (wire: z.infer<typeof topicWire>[]) =>
  wire.map((topic) => ({ name: topic.name, example: topic.example ?? "" }));

const rulesOf = (wire: z.infer<typeof rulesWire>): CompanyRules => ({
  business: wire.business,
  competitors: wire.competitors,
  onlyWork: wire.only_work,
  speakWell: wire.speak_well,
  forbiddenTopics: topicsOf(wire.forbidden_topics),
  blockedWords: wire.blocked_words,
  noPromises: wire.no_promises,
  harmful: wire.harmful,
  message: wire.message,
});

const viewOf = (wire: z.infer<typeof viewWire>): RulesView => ({
  scope: wire.scope,
  custom: wire.custom,
  canEdit: wire.can_edit,
  canSeeStopped: wire.can_see_stopped,
  rules: rulesOf(wire.rules),
  agency: wire.agency ? rulesOf(wire.agency) : null,
  platform: wire.platform
    ? {
        forbiddenTopics: topicsOf(wire.platform.forbidden_topics),
        blockedWords: wire.platform.blocked_words,
      }
    : null,
  sharedWithClients: wire.shared_with_clients ?? null,
  defaultMessage: wire.default_message,
  checkEnabled: wire.check.enabled,
  tokens: wire.tokens,
  limits: {
    businessChars: wire.limits.business_chars,
    messageChars: wire.limits.message_chars,
    competitors: wire.limits.competitors,
    competitorChars: wire.limits.competitor_chars,
    topics: wire.limits.topics,
    topicNameChars: wire.limits.topic_name_chars,
    topicExampleChars: wire.limits.topic_example_chars,
    words: wire.limits.words,
    wordChars: wire.limits.word_chars,
  },
  updatedBy: wire.updated_by?.name ?? null,
  updatedAt: wire.updated_date ?? null,
});

const isRule = (value: string): value is StopRule =>
  (STOP_RULES as readonly string[]).includes(value);

const stoppedOf = (wire: z.infer<typeof stoppedWire>): StoppedPage => ({
  days: wire.days,
  total: wire.total,
  byRule: Object.fromEntries(STOP_RULES.map((rule) => [rule, wire.by_rule[rule] ?? 0])) as Record<
    StopRule,
    number
  >,
  items: wire.items.flatMap((item) =>
    isRule(item.rule)
      ? [
          {
            id: item.id,
            rule: item.rule,
            detail: item.detail ?? null,
            stage: item.stage,
            date: item.date,
            person: item.person?.name ?? null,
          },
        ]
      : [],
  ),
});

/** The rules of the AI in the company entered (or the defaults of the platform, without companies). */
export async function getRules(session: SessionData): Promise<Result<RulesView, ApiError>> {
  const result = await tenshi().request({
    path: "/ai/rules",
    accessToken: session.at,
    schema: envelope(viewWire),
  });
  return result.ok ? ok(viewOf(result.value.data)) : result;
}

/** Saves the rules of the company; answers the view as the backend has it now. */
export async function putRules(
  session: SessionData,
  draft: RulesDraft,
): Promise<Result<RulesView, ApiError>> {
  const { rules } = draft;
  const body = {
    business: rules.business,
    competitors: rules.competitors,
    only_work: rules.onlyWork,
    speak_well: rules.speakWell,
    forbidden_topics: rules.forbiddenTopics,
    blocked_words: rules.blockedWords,
    no_promises: rules.noPromises,
    harmful: rules.harmful,
    message: rules.message,
    ...(draft.sharedWithClients === null ? {} : { shared_with_clients: draft.sharedWithClients }),
  };
  const result = await tenshi().request({
    method: "PUT",
    path: "/ai/rules",
    body,
    accessToken: session.at,
    schema: envelope(viewWire),
  });
  return result.ok ? ok(viewOf(result.value.data)) : result;
}

/** The questions the rules stopped in the last [days] days, newest first ([limit] from [offset]). */
export async function getStopped(
  session: SessionData,
  query: { days: number; limit: number; offset: number },
): Promise<Result<StoppedPage, ApiError>> {
  const result = await tenshi().request({
    path: "/ai/rules/stopped",
    query,
    accessToken: session.at,
    schema: envelope(stoppedWire),
  });
  return result.ok ? ok(stoppedOf(result.value.data)) : result;
}
