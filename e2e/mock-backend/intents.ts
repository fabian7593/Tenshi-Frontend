import type { createPlansMock } from "./plans";
import type { Call, Reply } from "./platform";
import { seatsOf } from "./seats";
import type { MockUser } from "./users";

/**
 * The consents and the plan chosen before paying, as backend 2.1k.4 answers them: `required_consents` in the
 * capabilities, `consents_required` when a sign-up lacks one, `consents_missing` and `plan_intent` in `/me/context`,
 * `POST /privacy/consents/batch` and `PUT/DELETE /me/plan_intent`. Test-only. `control` (`/__auth`) turns the consents on
 * (`consents: "on"`), publishes a new version of the terms (`"newTerms"`) or turns them off again. The news by email
 * (`newsletter: true`) live here too: who said yes, who said no and who was never asked.
 */

type Plans = ReturnType<typeof createPlansMock>;
interface Consent {
  type: string;
  version: string;
}
interface Intent {
  plan_code: string;
  price_id: number | null;
  /** The people of a price per person (backend 2.1r); `null` with any other price. */
  quantity: number | null;
}

const envelope = (status: number, message: string, data: unknown, info: string | null) => ({
  status: { id: status === 200 ? 1 : status, message, http_code: status },
  data,
  info,
});
const ok = (data: unknown): Reply => ({
  status: 200,
  body: envelope(200, "Success", data, "Success"),
});
const refuse = (status: number, data: unknown): Reply => ({
  status,
  body: envelope(status, "Bad Request", data, "INTERNAL-ONLY consents rule"),
});

const TERMS_NOW: Consent[] = [
  { type: "terms", version: "2026-01" },
  { type: "privacy", version: "2026-01" },
];

export function createIntentsMock(plans: Plans) {
  let required: Consent[] = [];
  let accepted = new Map<string, Map<string, string>>();
  let intents = new Map<string, Intent>();
  /** The people who registered through the form: their consents were sent with the sign-up. */
  let registered: { email: string; consents: Consent[] }[] = [];

  /** EMAIL.NEWSLETTER (backend 2.5): off as in a new project; `newsletter: true` of the control turns it on. */
  let newsletter = false;
  let news = new Map<string, boolean>();

  const acceptedBy = (email: string): Map<string, string> => {
    const key = email.toLowerCase();
    const found = accepted.get(key);
    if (found !== undefined) return found;
    const fresh = new Map<string, string>();
    accepted.set(key, fresh);
    return fresh;
  };
  const missingOf = (email: string): Consent[] =>
    required.filter((item) => acceptedBy(email).get(item.type) !== item.version);

  /** The plan must exist, be active and public; the price (optional) must be an active price of it. */
  const intentOf = (body: Record<string, unknown>): Intent | null => {
    const plan = plans.lookup.plan(body.plan_code);
    if (plan === undefined || plan.status !== "active" || !plan.is_public) return null;
    const priceId = typeof body.price_id === "number" ? body.price_id : null;
    const price = plan.prices.find((p) => p.id === priceId && p.status === "active");
    if (priceId !== null && price === undefined) return null;
    const quantity = price === undefined ? null : seatsOf(price, body.quantity);
    if (quantity === undefined) return null;
    return { plan_code: plan.code, price_id: priceId, quantity };
  };

  return {
    reset: () => {
      required = [];
      newsletter = false;
      news = new Map();
      accepted = new Map();
      intents = new Map();
      registered = [];
    },
    control: (body: Record<string, unknown>) => {
      if (typeof body.newsletter === "boolean") newsletter = body.newsletter;
      if (body.consents === "off") required = [];
      if (body.consents === "on") required = TERMS_NOW.map((item) => ({ ...item }));
      if (body.consents === "newTerms")
        required = TERMS_NOW.map((item) =>
          item.type === "terms" ? { ...item, version: "2026-02" } : { ...item },
        );
      // A person who already accepted every text now in force (so the gate does not show for them)
      if (typeof body.acceptFor === "string")
        for (const item of required) acceptedBy(body.acceptFor).set(item.type, item.version);
      return {
        required,
        registered,
        intents: Object.fromEntries(intents),
        news: Object.fromEntries(news),
      };
    },
    /** Backend 2.5, EMAIL.NEWSLETTER: the application asks who wants its news. */
    newsletter: (): boolean => newsletter,
    /** The answer of a person, from the sign-up, the switch of the profile or the question of the frame. */
    answerNews: (email: string, wanted: boolean): void => {
      news.set(email.toLowerCase(), wanted);
    },
    required: (): Consent[] => required,
    /** A sign-up that lacks a required consent (or has another version) is refused and nothing is created. */
    guardRegister: (call: Call): Reply | null => {
      if (call.method !== "POST" || call.path !== "/auth/register" || required.length === 0)
        return null;
      const sent = Array.isArray(call.body.consents) ? (call.body.consents as Consent[]) : [];
      const missing = required.filter(
        (item) => !sent.some((one) => one.type === item.type && one.version === item.version),
      );
      return missing.length === 0 ? null : refuse(400, { reason: "consents_required", missing });
    },
    /** After a good sign-up: what the person accepted and the plan they chose are theirs. */
    afterRegister: (call: Call, reply: Reply): void => {
      if (call.method !== "POST" || call.path !== "/auth/register" || reply.status !== 200) return;
      const email = String(call.body.email ?? "").toLowerCase();
      const sent = Array.isArray(call.body.consents) ? (call.body.consents as Consent[]) : [];
      for (const item of sent) acceptedBy(email).set(item.type, item.version);
      registered.push({ email, consents: sent });
      if (typeof call.body.news_emails === "boolean") news.set(email, call.body.news_emails);
      // A plan that is not valid is ignored at sign-up (only the PUT refuses it)
      const intent =
        typeof call.body.plan_intent === "object" && call.body.plan_intent !== null
          ? intentOf(call.body.plan_intent as Record<string, unknown>)
          : null;
      if (intent !== null) intents.set(email, intent);
    },
    /** `asked`: false for the super admin, who writes the news. */
    context: (email: string, asked = true) => {
      const intent = intents.get(email.toLowerCase());
      const plan = intent === undefined ? undefined : plans.lookup.plan(intent.plan_code);
      return {
        consents_missing: missingOf(email),
        newsletter:
          newsletter && asked
            ? {
                subscribed: news.get(email.toLowerCase()) === true,
                answered: news.has(email.toLowerCase()),
              }
            : null,
        plan_intent:
          intent === undefined || plan === undefined
            ? null
            : {
                ...intent,
                plan_name: plan.name,
                created_date: new Date().toISOString(),
              },
      };
    },
    /** The routes of the session; `null` when the call is not one of them. */
    route: (call: Call, user: MockUser): Reply | null => {
      const email = user.email.toLowerCase();
      if (call.path === "/me/plan_intent" && call.method === "PUT") {
        const intent = intentOf(call.body);
        if (intent === null)
          return refuse(400, { errors: [{ field: "plan_code", code: "invalid" }] });
        intents.set(email, intent);
        return ok({
          ...intent,
          plan_name: plans.lookup.plan(intent.plan_code)?.name ?? intent.plan_code,
          created_date: new Date().toISOString(),
        });
      }
      if (call.path === "/me/plan_intent" && call.method === "DELETE")
        return ok({ removed: intents.delete(email) });
      if (call.path === "/privacy/consents/batch" && call.method === "POST") {
        const sent = Array.isArray(call.body.consents) ? (call.body.consents as Consent[]) : [];
        const valid =
          sent.length > 0 &&
          sent.every((one) =>
            required.some((r) => r.type === one.type && r.version === one.version),
          );
        if (!valid) return refuse(400, { reason: "invalid_consent" });
        for (const one of sent) acceptedBy(email).set(one.type, one.version);
        return ok(null);
      }
      return null;
    },
    /** The intent of a person, for the tests that check what the server kept. */
    intentOf: (email: string): Intent | null => intents.get(email.toLowerCase()) ?? null,
  };
}
