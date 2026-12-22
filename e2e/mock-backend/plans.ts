import { PROJECT_CURRENCY, sentCurrency } from "./currency";
import { planOptions } from "./plan-options";
import type { Call, Reply } from "./platform";
import { languageOf, mergeTranslations, textsIn, type Translations } from "./texts";
import type { MockUser } from "./users";

/**
 * The plans and prices of the mock backend (module billing): the public list (`GET /plans`, API key only) and the
 * admin routes of the platform (`/plan/*`, `/plan_price/*`). It answers like the real backend: amounts are integers in
 * minor units, the period of a limit comes from the end of its metric, a code can be taken, a price in use is never
 * edited and the default plan is never archived. Test-only.
 */

type Status = "active" | "archived";
export interface Price {
  id: number;
  type: "recurring" | "prepaid" | "lifetime";
  /** With `per_seat`, the amount of one person. */
  amount: number;
  per_seat: boolean;
  currency: string;
  interval: "day" | "week" | "month" | "year" | null;
  interval_count: number;
  period_count: number | null;
  trial_days: number;
  status: Status;
  /** Some subscription uses it: it can only be archived. */
  used: boolean;
}
export interface Plan {
  id: number;
  code: string;
  name: string;
  description: string | null;
  currency: string;
  is_default: boolean;
  is_public: boolean;
  status: Status;
  limits: Record<string, number>;
  features: string[];
  credits: Record<string, number>;
  prices: Price[];
  active_subscribers: number;
  trial_subscribers: number;
  sort_order: number;
  created_date: string;
  /** The name and the description in other languages; the ones above are the original. */
  translations: Translations;
}

const envelope = (
  status: number,
  message: string,
  data: unknown,
  info: string | null,
  extra = {},
) => ({
  status: { id: status === 200 ? 1 : status, message, http_code: status },
  data,
  info,
  ...extra,
});
const ok = (data: unknown, info = "Success", extra = {}): Reply => ({
  status: 200,
  body: envelope(200, "Success", data, info, extra),
});
const refuse = (status: number, info: string, data: unknown = null): Reply => ({
  status,
  body: envelope(
    status,
    status === 403
      ? "Forbidden"
      : status === 404
        ? "Not Found"
        : status === 409
          ? "Conflict"
          : "Bad Request",
    data,
    info,
  ),
});
const bad = (field: string, info: string): Reply => refuse(400, info, { field });

const price = (
  id: number,
  amount: number,
  interval: "month" | "year",
  extra: Partial<Price> = {},
): Price => ({
  id,
  type: "recurring",
  amount,
  per_seat: false,
  currency: "USD",
  interval,
  interval_count: 1,
  period_count: null,
  trial_days: 0,
  status: "active",
  used: false,
  ...extra,
});

const blank = () => ({
  description: null,
  currency: "USD",
  is_default: false,
  is_public: true,
  status: "active" as Status,
  credits: {},
  active_subscribers: 0,
  trial_subscribers: 0,
  created_date: "2026-11-01T10:00:00Z",
  translations: {},
});

/** The plan paid per person: $7 a month each. It is there only when a test asks for it (`perSeat` of `/__billing`). */
const teamPlan = (): Plan => ({
  ...blank(),
  id: 5,
  code: "team",
  name: "Team",
  description: "One price for each person.",
  limits: { exports_per_month: 200 },
  features: ["branding"],
  prices: [
    price(5, 700, "month", { per_seat: true }),
    price(6, 7000, "year", { per_seat: true }),
    // Nobody buys it any more; who has it paid for a month and does not change its seats
    price(7, 700, "month", {
      type: "prepaid",
      period_count: 1,
      per_seat: true,
      status: "archived",
    }),
  ],
  sort_order: 2,
  translations: {
    es: { name: "Equipo", description: "Un precio por cada persona." },
    "pt-BR": { name: "Equipe", description: "Um preço por pessoa." },
  },
});

function seed(): Plan[] {
  const base = blank();
  return [
    // Neutral sample plans, the same as the backend's: people (`members`), exports a month and, for an agency, the
    // client workspaces it may run
    {
      ...base,
      id: 1,
      code: "free",
      name: "Free",
      description: "Try it with no card.",
      is_default: true,
      limits: { members: 2, exports_per_month: 5 },
      features: [],
      prices: [],
      active_subscribers: 12,
      sort_order: 1,
    },
    {
      ...base,
      id: 2,
      code: "pro",
      name: "Pro",
      description: "For a team that works every day.",
      limits: { members: 8, exports_per_month: 100 },
      features: ["branding"],
      prices: [
        price(1, 1900, "month", { trial_days: 14, used: true }),
        price(2, 19000, "year", { trial_days: 14 }),
      ],
      active_subscribers: 4,
      trial_subscribers: 2,
      sort_order: 2,
    },
    {
      ...base,
      id: 3,
      code: "agency",
      name: "Agency",
      description: "Run the workspaces of your clients.",
      limits: { members: 20, client_workspaces: 3, exports_per_month: 500 },
      features: ["branding", "white_label"],
      prices: [price(3, 4900, "month"), price(4, 49000, "year")],
      sort_order: 3,
    },
    {
      ...base,
      id: 4,
      code: "partner",
      name: "Partner",
      is_public: false,
      limits: {},
      features: [],
      prices: [],
      sort_order: 4,
    },
  ];
}

/** `period` of a limit: read from the end of the metric, `total` otherwise (as the backend does). */
const periodOf = (metric: string): "day" | "week" | "month" | "lifetime" => {
  const found = /_per_(day|week|month)$/.exec(metric);
  return found === null ? "lifetime" : (found[1] as "day" | "week" | "month");
};

/** A price as the API sends it: without the flag of the mock that says someone uses it. */
const publicPrice = (price: Price) => ({
  id: price.id,
  type: price.type,
  amount: price.amount,
  per_seat: price.per_seat,
  currency: price.currency,
  interval: price.interval,
  interval_count: price.interval_count,
  period_count: price.period_count,
  trial_days: price.trial_days,
  status: price.status,
});
const planWire = (plan: Plan, admin: boolean) => ({
  id: plan.id,
  code: plan.code,
  name: plan.name,
  description: plan.description,
  currency: plan.currency,
  is_default: plan.is_default,
  features: plan.features,
  limits: Object.entries(plan.limits).map(([metric, limit]) => ({
    metric,
    limit,
    period: periodOf(metric),
  })),
  credits: Object.entries(plan.credits).map(([type, credits]) => ({ type, credits })),
  prices: (admin ? plan.prices : plan.prices.filter((item) => item.status === "active")).map(
    publicPrice,
  ),
  ...(admin
    ? {
        is_public: plan.is_public,
        status: plan.status,
        active_subscribers: plan.active_subscribers,
        trial_subscribers: plan.trial_subscribers,
        translations: plan.translations,
      }
    : {}),
});

const PLAN_CODE = /^[a-z0-9][a-z0-9_-]{0,49}$/;
const KEY = /^[A-Za-z][A-Za-z0-9_.]{0,99}$/;

export function createPlansMock(
  providers: () => unknown[] = () => [],
  languages: () => string[] = () => ["en"],
) {
  let plans = seed();
  let nextPlan = 10;
  let nextPrice = 100;
  const billing = {
    on: true,
    trial: "end" as "end" | "start",
    /** `PLANS.TIMEZONE`: the zone of every billing date. */
    timezone: "UTC",
    empty: false,
    noYearly: false,
    /** The plan paid per person is on sale. */
    perSeat: false,
    /** Agency is paid once, for life. */
    forLife: false,
    /** Pro is also sold every 3 months, 3 months at once and for life. */
    manyWays: false,
  };

  const find = (id: unknown) => plans.find((plan) => plan.id === Number(id));
  const findPrice = (id: unknown) => {
    for (const plan of plans) {
      const found = plan.prices.find((item) => item.id === Number(id));
      if (found !== undefined) return { plan, price: found };
    }
    return undefined;
  };

  /** Reads the body of a plan; the first problem comes back as the 400 the backend would send. */
  const readPlan = (body: Record<string, unknown>, creating: boolean): Partial<Plan> | Reply => {
    const out: Partial<Plan> = {};
    if (creating) {
      if (typeof body.code !== "string" || !PLAN_CODE.test(body.code))
        return bad("code", "Invalid code");
      out.code = body.code;
    }
    if (typeof body.name !== "string" || body.name.trim() === "" || body.name.length > 150)
      return bad("name", "Invalid name");
    out.name = body.name.trim();
    out.description = typeof body.description === "string" ? body.description : null;
    out.is_public = body.is_public !== false;
    out.is_default = body.is_default === true;
    const limits: Record<string, number> = {};
    for (const [metric, value] of Object.entries((body.limits ?? {}) as Record<string, unknown>)) {
      if (!KEY.test(metric) || typeof value !== "number" || value < 0)
        return bad("limits", "Invalid limit");
      limits[metric] = value;
    }
    out.limits = limits;
    const features = Array.isArray(body.features) ? body.features : [];
    if (!features.every((item) => typeof item === "string" && KEY.test(item)))
      return bad("features", "Invalid feature");
    out.features = features as string[];
    const credits: Record<string, number> = {};
    for (const [type, value] of Object.entries((body.credits ?? {}) as Record<string, unknown>)) {
      if (!KEY.test(type) || typeof value !== "number" || value < 0)
        return bad("credits", "Invalid credits");
      credits[type] = value;
    }
    out.credits = credits;
    return out;
  };

  const makeDefault = (target: Plan) => {
    for (const plan of plans) plan.is_default = plan === target;
  };

  const readPrice = (
    body: Record<string, unknown>,
  ): Omit<Price, "id" | "status" | "used"> | Reply => {
    const type = body.type;
    if (type !== "recurring" && type !== "prepaid" && type !== "lifetime")
      return bad("type", "Invalid type");
    if (!Number.isInteger(body.amount) || (body.amount as number) <= 0)
      return bad("amount", "Invalid amount");
    const interval = typeof body.interval === "string" ? body.interval : null;
    if (type !== "lifetime" && !["day", "week", "month", "year"].includes(interval ?? ""))
      return bad("interval", "Invalid interval");
    const count = typeof body.interval_count === "number" ? body.interval_count : 1;
    if (!Number.isInteger(count) || count < 1)
      return bad("interval_count", "Invalid interval count");
    if (type === "prepaid" && !Number.isInteger(body.period_count))
      return bad("period_count", "Invalid periods");
    const trial = typeof body.trial_days === "number" ? body.trial_days : 0;
    if (!Number.isInteger(trial) || trial < 0 || trial > 366)
      return bad("trial_days", "Invalid trial");
    if (body.per_seat === true && type === "lifetime") return bad("per_seat", "Invalid per seat");
    const currency = sentCurrency(body.currency);
    if (currency === null)
      return bad(
        "currency",
        `currency must be ${PROJECT_CURRENCY}: the whole project charges in one currency`,
      );
    return {
      type,
      amount: body.amount as number,
      // Like the backend: the whole price is written again, and one that does not say it is for the whole company
      per_seat: body.per_seat === true,
      currency,
      interval: type === "lifetime" ? null : (interval as Price["interval"]),
      interval_count: type === "lifetime" ? 1 : count,
      period_count: type === "prepaid" ? (body.period_count as number) : null,
      trial_days: type === "recurring" ? trial : 0,
    };
  };

  const sorted = (rows: Plan[], sort: string, order: string): Plan[] => {
    const key = (plan: Plan): string | number =>
      sort === "name"
        ? plan.name.toLowerCase()
        : sort === "code"
          ? plan.code
          : sort === "status"
            ? plan.status
            : sort === "created_date"
              ? plan.created_date
              : plan.sort_order;
    const direction = order === "desc" ? -1 : 1;
    return [...rows].sort((a, b) =>
      key(a) < key(b) ? -direction : key(a) > key(b) ? direction : 0,
    );
  };

  return {
    reset: () => {
      plans = seed();
      nextPlan = 10;
      nextPrice = 100;
      billing.on = true;
      billing.trial = "end";
      billing.timezone = "UTC";
      billing.empty = false;
      billing.noYearly = false;
      billing.perSeat = false;
      billing.forLife = false;
      billing.manyWays = false;
    },
    /** `/__billing`: turns the module off (`on: false`) or picks when a trial asks for a payment method. */
    control: (body: Record<string, unknown>) => {
      if (typeof body.on === "boolean") billing.on = body.on;
      // `perSeat`: the plan Team, $7 a month per person, is on sale with the others
      if (typeof body.perSeat === "boolean") {
        billing.perSeat = body.perSeat;
        plans = plans.filter((plan) => plan.code !== "team");
        if (body.perSeat) {
          const team = teamPlan();
          // Between the plans it competes with
          plans.splice(2, 0, team);
        }
      }
      // `forLife`: Agency is sold with one payment, for life
      if (typeof body.forLife === "boolean") {
        billing.forLife = body.forLife;
        const agency = plans.find((plan) => plan.code === "agency");
        if (agency !== undefined && body.forLife)
          agency.prices = [price(8, 99900, "month", { type: "lifetime", interval: null })];
      }
      // `manyWays`: Pro has five ways of paying; with `noYearly` the price page offers four
      if (typeof body.manyWays === "boolean") {
        billing.manyWays = body.manyWays;
        const pro = plans.find((plan) => plan.code === "pro");
        if (pro !== undefined && body.manyWays)
          pro.prices.push(
            price(31, 39900, "month", { type: "lifetime", interval: null }),
            price(32, 4800, "month", { type: "prepaid", period_count: 3 }),
            price(33, 5100, "month", { interval_count: 3 }),
          );
      }
      if (body.trial === "end" || body.trial === "start") billing.trial = body.trial;
      if (typeof body.timezone === "string") billing.timezone = body.timezone;
      // `empty`: no plan is on sale for the public (the price page shows its empty state)
      if (typeof body.empty === "boolean") billing.empty = body.empty;
      // `noYearly`: the public list has no yearly price (the price page shows no monthly / yearly selector)
      if (typeof body.noYearly === "boolean") billing.noYearly = body.noYearly;
      return { ...billing };
    },
    /** What `GET /app/capabilities` says about billing: `null` when the module is off. */
    capability: () =>
      billing.on
        ? {
            currency: PROJECT_CURRENCY,
            trial_payment_method: billing.trial,
            timezone: billing.timezone,
            // 2.1x: the fake provider saves methods; Stripe's wallets only where Stripe is on
            payment_methods: true,
            wallets: [],
            renewal_notice_days: 7,
            // The one list of the backend (the cancel form reads it from here)
            cancel_reasons: [
              "too_expensive",
              "missing_features",
              "not_using",
              "switching",
              "other",
            ],
          }
        : null,
    isOn: () => billing.on,
    /** The plan of a code and the price of an id (with its plan), for the subscriptions of the mock. */
    lookup: {
      plan: (code: unknown): Plan | undefined => plans.find((plan) => plan.code === code),
      price: (id: unknown): { plan: Plan; price: Price } | undefined => findPrice(id),
      defaultPlan: (): Plan | undefined => plans.find((plan) => plan.is_default),
      /** The name of a plan in the language of the request, as every answer for a customer gives it. */
      nameIn: (plan: Plan, call: Pick<Call, "headers">): string =>
        textsIn(plan, languageOf(call, languages())).name,
      /** When a trial asks for the payment method: at the `start` or at the `end`. */
      trialMode: (): "end" | "start" => billing.trial,
    },
    /** Public routes: no session. */
    publicRoute: (call: Call): Reply | null => {
      if (call.method !== "GET" || call.path !== "/plans") return null;
      if (!billing.on) return refuse(404, "Entry doesn't exists");
      const shown = billing.empty
        ? []
        : plans.filter((plan) => plan.status === "active" && plan.is_public);
      return ok(
        {
          plans: shown.map((plan) => {
            const wire = planWire(textsIn(plan, languageOf(call, languages())), false);
            return billing.noYearly
              ? { ...wire, prices: wire.prices.filter((item) => item.interval !== "year") }
              : wire;
          }),
          default_plan: plans.find((plan) => plan.is_default)?.code ?? "",
          payment_providers: providers(),
        },
        "Get Plans Successful",
      );
    },
    /** Admin routes; `null` when the path is not one of them. */
    route: (call: Call, user: MockUser): Reply | null => {
      const { method, path, query, body } = call;
      if (!path.startsWith("/plan/") && !path.startsWith("/plan_price/")) return null;
      if (!billing.on) return refuse(404, "Entry doesn't exists");
      const allow = (key: string) => user.permissions[key] !== undefined;
      const denied = refuse(403, "Forbidden");
      if (method === "GET" && path === "/plan/get_all") {
        if (!allow("plan.get_all")) return denied;
        const q = (query.get("q") ?? "").toLowerCase();
        const status = query.get("status");
        const isPublic = query.get("is_public");
        let rows = plans.filter(
          (plan) =>
            (q === "" || plan.name.toLowerCase().includes(q) || plan.code.includes(q)) &&
            (status === null || plan.status === status) &&
            (isPublic === null || String(plan.is_public) === isPublic),
        );
        rows = sorted(rows, query.get("sort") ?? "sort_order", query.get("order") ?? "asc");
        const size = Math.min(200, Math.max(1, Number(query.get("size") ?? 25) || 25));
        const page = Math.max(1, Number(query.get("page") ?? 1) || 1);
        return ok(
          rows.slice((page - 1) * size, page * size).map((plan) => planWire(plan, true)),
          "Get Entries Successful",
          {
            pagination: {
              total: rows.length,
              page,
              size,
              total_pages: Math.max(1, Math.ceil(rows.length / size)),
            },
          },
        );
      }
      if (method === "GET" && path === "/plan/options") {
        if (!allow("plan.get_all")) return denied;
        return ok(planOptions());
      }
      if (method === "GET" && path === "/plan/get") {
        if (!allow("plan.get_all")) return denied;
        const plan = find(query.get("id"));
        return plan === undefined ? refuse(404, "Entry doesn't exists") : ok(planWire(plan, true));
      }
      if (method === "POST" && path === "/plan/add") {
        if (!allow("plan.create")) return denied;
        const read = readPlan(body, true);
        if ("status" in read && "body" in read) return read;
        const data = read;
        if (plans.some((plan) => plan.code === data.code))
          return refuse(409, "The plan code is already taken");
        const texts = mergeTranslations(
          {},
          body.translations,
          ["name", "description"],
          languages(),
        );
        if ("refused" in texts) return texts.refused;
        const plan: Plan = {
          translations: texts.translations,
          id: nextPlan++,
          code: String(data.code),
          name: String(data.name),
          description: data.description ?? null,
          currency: "USD",
          is_default: false,
          is_public: data.is_public ?? true,
          status: "active",
          limits: data.limits ?? {},
          features: data.features ?? [],
          credits: data.credits ?? {},
          prices: [],
          active_subscribers: 0,
          trial_subscribers: 0,
          sort_order: plans.length + 1,
          created_date: new Date().toISOString(),
        };
        plans.push(plan);
        if (data.is_default === true) makeDefault(plan);
        return ok(planWire(plan, true), "Add Entry Successful");
      }
      if (method === "PUT" && path === "/plan/edit") {
        if (!allow("plan.update")) return denied;
        const plan = find(query.get("id"));
        if (plan === undefined) return refuse(404, "Entry doesn't exists");
        const read = readPlan(body, false);
        if ("status" in read && "body" in read) return read;
        const data = read;
        const texts = mergeTranslations(
          plan.translations,
          body.translations,
          ["name", "description"],
          languages(),
        );
        if ("refused" in texts) return texts.refused;
        Object.assign(plan, {
          translations: texts.translations,
          name: data.name,
          description: data.description,
          is_public: data.is_public,
          limits: data.limits,
          features: data.features,
          credits: data.credits,
        });
        if (data.is_default === true) makeDefault(plan);
        return ok(planWire(plan, true), "Edit Entry Successful");
      }
      if (method === "POST" && path === "/plan/archive") {
        if (!allow("plan.update")) return denied;
        const plan = find(query.get("id"));
        if (plan === undefined) return refuse(404, "Entry doesn't exists");
        if (plan.is_default) return refuse(400, "The default plan cannot be archived");
        plan.status = "archived";
        return ok(planWire(plan, true), "Archive Entry Successful");
      }
      if (method === "POST" && path === "/plan_price/add") {
        if (!allow("plan_price.create")) return denied;
        const plan = find(body.plan_id);
        if (plan === undefined) return bad("plan_id", "Invalid plan");
        if (plan.status === "archived") return refuse(400, "An archived plan takes no new prices");
        const read = readPrice(body);
        if ("status" in read && "body" in read) return read;
        const created: Price = {
          ...read,
          id: nextPrice++,
          status: "active",
          used: false,
        };
        plan.prices.push(created);
        return ok({ ...publicPrice(created), plan_id: plan.id }, "Add Entry Successful");
      }
      if (method === "PUT" && path === "/plan_price/edit") {
        if (!allow("plan_price.update")) return denied;
        const found = findPrice(query.get("id"));
        if (found === undefined) return refuse(404, "Entry doesn't exists");
        if (found.price.used) return refuse(409, "The price is in use and cannot be edited");
        const read = readPrice(body);
        if ("status" in read && "body" in read) return read;
        Object.assign(found.price, read);
        return ok({ ...publicPrice(found.price), plan_id: found.plan.id }, "Edit Entry Successful");
      }
      if (method === "POST" && path === "/plan_price/archive") {
        if (!allow("plan_price.update")) return denied;
        const found = findPrice(query.get("id"));
        if (found === undefined) return refuse(404, "Entry doesn't exists");
        found.price.status = "archived";
        return ok(
          { ...publicPrice(found.price), plan_id: found.plan.id },
          "Archive Entry Successful",
        );
      }
      return null;
    },
  };
}
