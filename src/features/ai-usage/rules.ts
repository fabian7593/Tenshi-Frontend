/**
 * The use of the AI (`GET /ai/usage/summary`, step 7): its views and what a page works out of them. Pure. The credit is the
 * unit a company pays with, so it goes first; the tokens, what a model measures, are the detail.
 */

/** Whose use a page shows: my own, my company's or every company's (the super admin). */
export type Reach = "mine" | "organization" | "platform";

export interface UsageTotals {
  requests: number;
  failed: number;
  tokens: number;
  credits: number;
  /** What the provider charged, in US dollars; only the platform reads it. */
  costUsd: number | null;
}
export interface UsageRow extends UsageTotals {
  /** The day, the purpose, the level, the id of the person…; `null`: the rows without one. */
  key: string | null;
  /** The name of the person or of the company, when the key is an id. */
  label: string | null;
  /** 3.2.5, the row of the app itself (the platform): what its use would cost in credits, though nobody pays it. */
  creditsEquivalent?: number | null;
}
export interface UsageSummary {
  totals: UsageTotals;
  rows: readonly UsageRow[];
}
/** What people said of the answers of the period. */
export interface UsefulView {
  votes: number;
  /** 0 to 100; `null` when nobody said anything. */
  percent: number | null;
}

/* ---------- The period ---------- */

export const USAGE_PERIODS = ["month", "last_month", "30d", "90d", "custom"] as const;
export type UsagePeriod = (typeof USAGE_PERIODS)[number];
/** The longest period the backend accepts. */
const MAX_DAYS = 366;
const DAY = 86_400_000;

export interface UsageQuery {
  period: UsagePeriod;
  /** `YYYY-MM-DD`, both included (the days of the backend, UTC). */
  from: string;
  to: string;
  /** Only this person (the company's page). */
  person: string | null;
  /** The two days asked cannot be read: this month is shown instead, and the page says so. */
  invalid: boolean;
}

const dayOf = (time: number): string => new Date(time).toISOString().slice(0, 10);
const timeOf = (day: string): number | null => {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(day)) return null;
  const time = Date.parse(`${day}T00:00:00Z`);
  return Number.isNaN(time) || dayOf(time) !== day ? null : time;
};

type Params = Readonly<Record<string, string | string[] | undefined>>;
const first = (value: string | string[] | undefined): string =>
  (Array.isArray(value) ? value[0] : value) ?? "";

/** The period and the person of the address; anything else is this month and everybody. */
export function parseUsageQuery(params: Params, now: Date): UsageQuery {
  const today = timeOf(now.toISOString().slice(0, 10)) ?? 0;
  const monthStart = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1);
  const asked = first(params.period);
  const period = USAGE_PERIODS.find((name) => name === asked) ?? "month";
  const who = first(params.person);
  const person = /^[A-Za-z0-9-]{1,64}$/.test(who) ? who : null;
  const between = (from: number, to: number, invalid = false): UsageQuery => ({
    period: invalid ? "month" : period,
    from: dayOf(from),
    to: dayOf(to),
    person,
    invalid,
  });
  if (period === "30d" || period === "90d")
    return between(today - (period === "30d" ? 29 : 89) * DAY, today);
  if (period === "last_month")
    return between(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - 1, 1), monthStart - DAY);
  if (period === "custom") {
    const from = timeOf(first(params.from));
    const to = timeOf(first(params.to));
    const right = from !== null && to !== null && from <= to && (to - from) / DAY < MAX_DAYS;
    return right ? between(from, to) : between(monthStart, today, true);
  }
  return between(monthStart, today);
}

/** The address of a page with a period and a person (what is the default is not written). */
export function usageHref(
  base: string,
  query: Pick<UsageQuery, "period" | "from" | "to" | "person">,
): string {
  const params = new URLSearchParams();
  if (query.period !== "month") params.set("period", query.period);
  if (query.period === "custom") {
    params.set("from", query.from);
    params.set("to", query.to);
  }
  if (query.person !== null) params.set("person", query.person);
  const text = params.toString();
  return text === "" ? base : `${base}?${text}`;
}

/* ---------- What it was used for ---------- */

/** The parts of the app a person knows. A purpose of a project goes to the one of its name, or to "other". */
export const USAGE_AREAS = [
  "chat",
  "sources",
  "agents",
  "tasks",
  "form",
  "report",
  "search",
  "other",
] as const;
export type UsageArea = (typeof USAGE_AREAS)[number];

const AREA_OF: Readonly<Record<string, UsageArea>> = {
  rag: "sources",
  embed: "sources",
  embeddings: "sources",
  agent: "agents",
  run: "agents",
  task: "tasks",
};

/** The part of the app a purpose belongs to: what goes before ":" ("agent:exam" is of the agents). */
export function areaOf(purpose: string | null): UsageArea {
  const head = (purpose ?? "").split(":")[0] ?? "";
  return AREA_OF[head] ?? USAGE_AREAS.find((area) => area === head) ?? "other";
}

const NOTHING: UsageTotals = { requests: 0, failed: 0, tokens: 0, credits: 0, costUsd: null };
const add = (a: UsageTotals, b: UsageTotals): UsageTotals => ({
  requests: a.requests + b.requests,
  failed: a.failed + b.failed,
  tokens: a.tokens + b.tokens,
  credits: a.credits + b.credits,
  costUsd: a.costUsd === null && b.costUsd === null ? null : (a.costUsd ?? 0) + (b.costUsd ?? 0),
});

/** The rows by purpose as parts of the app, the biggest first by what [unit] counts. */
export function byArea(rows: readonly UsageRow[], unit: UsageUnit) {
  const sums = new Map<UsageArea, UsageTotals>();
  for (const row of rows) {
    const area = areaOf(row.key);
    sums.set(area, add(sums.get(area) ?? NOTHING, row));
  }
  return [...sums].map(([area, totals]) => ({ area, ...totals })).sort((a, b) => b[unit] - a[unit]);
}

/** The days of the period, also the ones with no use, so the line falls to zero instead of skipping them. */
export function everyDay(rows: readonly UsageRow[], from: string, to: string) {
  const known = new Map(rows.map((row) => [row.key, row]));
  const start = timeOf(from) ?? 0;
  const end = timeOf(to) ?? start;
  const days: ({ day: string } & UsageTotals)[] = [];
  for (let time = start; time <= end && days.length <= MAX_DAYS; time += DAY) {
    const day = dayOf(time);
    days.push({ ...NOTHING, ...known.get(day), day });
  }
  return days;
}

/** What the charts measure: credits where the app has them, tokens where it does not. */
export type UsageUnit = "credits" | "tokens";

/* ---------- The platform ---------- */

/**
 * What a group brought in and what is left of it. The credits count at the cheapest price they are sold (the worst case), so
 * the real margin is this one or better. `null` without a price or without anything charged.
 */
export function marginOf(
  totals: Pick<UsageTotals, "credits" | "costUsd">,
  usdPerCredit: number | null,
): { chargedUsd: number | null; percent: number | null } {
  if (usdPerCredit === null) return { chargedUsd: null, percent: null };
  const chargedUsd = totals.credits * usdPerCredit;
  if (chargedUsd <= 0) return { chargedUsd, percent: null };
  return { chargedUsd, percent: ((chargedUsd - (totals.costUsd ?? 0)) / chargedUsd) * 100 };
}

/** A model and what it leaves (`GET /ai/margins`). */
export interface ModelMargin {
  provider: string;
  model: string;
  local: boolean;
  /** When its price was last reviewed (`YYYY-MM-DD`); `null` without a price. */
  priceSince: string | null;
  priceStale: boolean;
  marginPercent: number | null;
  blocked: boolean;
}
export interface PlatformMargins {
  usdPerCredit: number | null;
  minPercent: number;
  models: readonly ModelMargin[];
}
