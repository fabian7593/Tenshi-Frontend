import type { Reply } from "./platform";

/**
 * 4d, the rules of the AI in the mock backend (backend 3.1.21): `GET` and `PUT /ai/rules` per company, `GET
 * /ai/rules/stopped` (when, who and which rule, never the text), and the check of a question of the chat: a blocked word
 * or a competitor (whole word, case aside) stops it before the model, with only `done` (`out_of_bounds`, not stored,
 * 1 credit of the check). Test-only.
 */

interface Topic {
  name: string;
  example: string;
}
interface Rules {
  business: string;
  competitors: string[];
  only_work: boolean;
  speak_well: boolean;
  forbidden_topics: Topic[];
  blocked_words: string[];
  no_promises: boolean;
  harmful: "standard" | "strict";
  message: string;
}
interface Stop {
  id: number;
  rule: string;
  detail: string;
  stage: "question";
  date: string;
  person: { id: string; name: string };
}

const DEFAULTS: Rules = {
  business: "",
  competitors: [],
  only_work: true,
  speak_well: true,
  forbidden_topics: [],
  blocked_words: [],
  no_promises: true,
  harmful: "standard",
  message: "",
};
const LIMITS = {
  business_chars: 300,
  message_chars: 300,
  competitors: 30,
  competitor_chars: 80,
  topics: 20,
  topic_name_chars: 120,
  topic_example_chars: 200,
  words: 100,
  word_chars: 60,
};
const STOP_RULES = ["blocked_word", "competitor", "off_topic", "forbidden_topic", "harmful"];
/** The credits of the check of the rules. */
const CHECK_CREDITS = 1;

const envelope = (status: number, message: string, data: unknown) => ({
  status: { id: status === 200 ? 1 : status, message, http_code: status },
  data,
  info: status === 200 ? "Success" : "INTERNAL-ONLY rules",
});
const ok = (data: unknown): Reply => ({ status: 200, body: envelope(200, "Success", data) });
const refuse = (status: number, message: string, data: unknown): Reply => ({
  status,
  body: envelope(status, message, data),
});
const sse = (event: string, data: unknown) => `event: ${event}\ndata: ${JSON.stringify(data)}\n\n`;
const texts = (value: unknown) =>
  Array.isArray(value) ? value.filter((item): item is string => typeof item === "string") : [];
const hasWord = (text: string, word: string) =>
  new RegExp(
    `(^|[^\\p{L}\\p{N}])${word.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}($|[^\\p{L}\\p{N}])`,
    "iu",
  ).test(text);

export function createAiRulesMock() {
  const rules = new Map<string, Rules>();
  const stops = new Map<string, Stop[]>();
  let next = 1;

  const reset = () => {
    rules.clear();
    stops.clear();
    next = 1;
  };
  const rulesOf = (space: string | null) =>
    (space === null ? undefined : rules.get(space)) ?? DEFAULTS;

  const view = (space: string | null, canEdit: boolean) => {
    const own = rulesOf(space);
    return {
      scope: space === null ? "platform" : "company",
      custom: space !== null && rules.has(space),
      can_edit: space !== null && canEdit,
      can_see_stopped: canEdit,
      rules: own,
      agency: null,
      platform: space === null ? null : { forbidden_topics: [], blocked_words: [] },
      shared_with_clients: null,
      default_message: "I can only help with matters of the company.",
      check: { enabled: true },
      tokens: 40 + Math.round(JSON.stringify(own).length / 4),
      limits: LIMITS,
      updated_by: null,
      updated_date: null,
    };
  };

  const stopped = (space: string | null, query: URLSearchParams) => {
    const days = Number(query.get("days") ?? 30);
    const limit = Number(query.get("limit") ?? 50);
    const offset = Number(query.get("offset") ?? 0);
    const list = [...(stops.get(space ?? "platform") ?? [])].reverse();
    const byRule = Object.fromEntries(
      STOP_RULES.map((rule) => [rule, list.filter((item) => item.rule === rule).length]),
    );
    return {
      days,
      total: list.length,
      by_rule: byRule,
      items: list.slice(offset, offset + limit).map((item) => ({ ...item, id: String(item.id) })),
    };
  };

  /** `/ai/rules[/stopped]` of the company entered ([space]; null without companies). */
  const route = (
    method: string,
    path: string,
    query: URLSearchParams,
    body: Record<string, unknown>,
    space: string | null,
    canEdit: boolean,
  ): Reply | null => {
    if (path === "/ai/rules/stopped" && method === "GET")
      return canEdit ? ok(stopped(space, query)) : refuse(403, "Forbidden", null);
    if (path !== "/ai/rules") return null;
    if (method === "GET") return ok(view(space, canEdit));
    if (method !== "PUT") return null;
    if (space === null) return refuse(409, "Conflict", null);
    if (!canEdit) return refuse(403, "Forbidden", null);
    const business = typeof body.business === "string" ? body.business : "";
    if (business.length > LIMITS.business_chars)
      return refuse(400, "Bad Request", {
        field: "business",
        reason: "too_long",
        max: LIMITS.business_chars,
      });
    const topics = (Array.isArray(body.forbidden_topics) ? body.forbidden_topics : []) as Topic[];
    rules.set(space, {
      business,
      competitors: texts(body.competitors),
      only_work: body.only_work !== false,
      speak_well: body.speak_well === true,
      forbidden_topics: topics.map((topic) => ({ name: topic.name, example: topic.example })),
      blocked_words: texts(body.blocked_words),
      no_promises: body.no_promises === true,
      harmful: body.harmful === "strict" ? "strict" : "standard",
      message: typeof body.message === "string" ? body.message : "",
    });
    return ok({ ...view(space, canEdit), changed: true });
  };

  /**
   * Step 5 too: a text that breaks the rules of [space] (a blocked word or a competitor) is recorded as a stop, and the
   * message for out of bounds is given back; null when it may go on.
   */
  const stopOf = (
    space: string | null,
    message: string,
    person: { id: string; name: string },
  ): { rule: string; message: string } | null => {
    const own = rulesOf(space);
    const word = own.blocked_words.find((item) => hasWord(message, item));
    const competitor =
      word === undefined ? own.competitors.find((item) => hasWord(message, item)) : undefined;
    const detail = word ?? competitor;
    if (detail === undefined) return null;
    const rule = word === undefined ? "competitor" : "blocked_word";
    const key = space ?? "platform";
    stops.set(key, [
      ...(stops.get(key) ?? []),
      { id: next++, rule, detail, stage: "question", date: new Date().toISOString(), person },
    ]);
    return {
      rule,
      message: own.message === "" ? "I can only help with matters of the company." : own.message,
    };
  };

  /** A question that breaks the rules of [space]: `done` with the message, not stored; null when it may go on. */
  const check = (
    space: string | null,
    message: string,
    conversationId: string | null,
    person: { id: string; name: string },
  ): Reply | null => {
    const stop = stopOf(space, message, person);
    if (stop === null) return null;
    const rule = stop.rule;
    return {
      status: 200,
      body: null,
      stream: {
        delayMs: 15,
        pieces: [],
        last: () =>
          sse("done", {
            conversation_id: conversationId,
            message_id: null,
            answer: stop.message,
            finish_reason: "out_of_bounds",
            credits: CHECK_CREDITS,
            usage: { input_tokens: 0, output_tokens: 0, total_tokens: 0 },
            citations: [],
            knowledge: [],
            web_credits: 0,
            rules_credits: CHECK_CREDITS,
            stopped: { rule, stage: "question" },
          }),
      },
    };
  };

  return { reset, route, check, stopOf };
}
