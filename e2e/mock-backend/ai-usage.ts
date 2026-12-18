import type { Call, Reply } from "./platform";

/**
 * Step 7, the use of the AI in the mock backend, with the shapes and the refusals of the real one: `GET /ai/usage/summary`
 * and `GET /ai/feedback/summary` for me, for my company (`ai.usage_organization`) and for the platform (the super admin),
 * which alone reads the cost. The numbers are fixed, on the first day asked. Test-only.
 */

const reply = (status: number, data: unknown): Reply => ({
  status,
  body: {
    status: { id: status === 200 ? 1 : status, message: "Success", http_code: status },
    data,
    info: status === 200 ? "Success" : "INTERNAL-ONLY ai usage",
  },
});

interface Use {
  person: string | null;
  purpose: string;
  tier: string;
  model: string;
  company: string | null;
  calls: number;
  errors: number;
  tokens: number;
  credits: number;
  cost: number;
}
const usage = (
  person: string | null,
  purpose: string,
  tier: string,
  company: string | null,
  [calls, tokens, credits, cost]: readonly [number, number, number, number],
  errors = 0,
): Use => ({
  person,
  purpose,
  tier,
  company,
  model: tier === "advanced" ? "anthropic/claude" : "ollama/qwen2.5",
  calls,
  errors,
  tokens,
  credits,
  cost,
});

const LUCIA = "11111111-aaaa-4aaa-8aaa-111111111111";
const MARCO = "22222222-bbbb-4bbb-8bbb-222222222222";
const NAMES: Readonly<Record<string, string>> = { [LUCIA]: "Lucía Mora", [MARCO]: "Marco Solís" };
const MINE = "me";
const COMPANIES: Readonly<Record<string, string>> = { c1: "Panadería Luna", c2: "Agencia Nube" };

const USES: readonly Use[] = [
  usage(LUCIA, "chat", "advanced", "c1", [12, 71_000, 520, 1.2]),
  usage(MARCO, "agent:quote", "standard", "c1", [9, 64_000, 410, 0], 1),
  usage(MINE, "rag:ask", "standard", "c1", [5, 51_000, 310, 0]),
  usage(LUCIA, "chat", "advanced", "c2", [20, 90_000, 900, 4.9]),
  usage(null, "embeddings:reindex", "", null, [2, 30_000, 0, 0]),
];

/** `GET /ai/margins`: a local model, and one whose provider raised its price, so it is stopped. */
const MARGINS = {
  credit_value_usd: 0.01,
  cheapest_source: { kind: "pack", id: 1, name: "Starter" },
  unconverted_currencies: [],
  min_margin_percent: 30,
  plan_max_percent: 35,
  worst_usd_per_credit: 0.005,
  worst_usd_per_credit_standard: 0,
  models: [
    {
      provider: "ollama",
      model: "qwen2.5",
      local: true,
      price: null,
      price_stale: false,
      margin_percent: 100,
      status: "active",
      reason: null,
    },
    {
      provider: "anthropic",
      model: "claude",
      local: false,
      price: { input_per_million: 3, output_per_million: 15, since: "2026-12-01" },
      price_stale: false,
      margin_percent: 18,
      status: "blocked",
      reason: "margin_below_min",
    },
  ],
  web_search: null,
  plans: [],
};

const KEYS: Readonly<Record<string, (one: Use) => string | null>> = {
  purpose: (one) => one.purpose,
  tier: (one) => one.tier,
  user: (one) => one.person,
  model: (one) => one.model,
  organization: (one) => one.company,
};

/** Who asks: their permissions in the company entered, and whether they are of the platform. */
export interface UsageWho {
  organizationId: string | null;
  seesCompany: boolean;
  platform: boolean;
}

const sumOf = (uses: readonly Use[], cost: boolean) => {
  const total = (pick: (one: Use) => number) => uses.reduce((sum, one) => sum + pick(one), 0);
  const tokens = total((one) => one.tokens);
  return {
    calls: total((one) => one.calls),
    errors: total((one) => one.errors),
    input_tokens: Math.round(tokens * 0.8),
    output_tokens: tokens - Math.round(tokens * 0.8),
    total_tokens: tokens,
    credits: total((one) => one.credits),
    ...(cost ? { cost_usd: total((one) => one.cost) } : {}),
  };
};

export function createAiUsageMock() {
  /** The use a reach reads, or the status of the refusal. */
  const usesOf = (scope: string, who: UsageWho, person: string | null): readonly Use[] | number => {
    const only = (uses: readonly Use[]) =>
      person === null ? uses : uses.filter((one) => one.person === person);
    if (scope === "mine") return USES.filter((one) => one.person === MINE);
    if (scope === "organization") {
      if (who.organizationId === null) return 400;
      return who.seesCompany ? only(USES.filter((one) => one.company === "c1")) : 403;
    }
    return who.platform ? only(USES) : 403;
  };

  const route = ({ method, path, query }: Call, who: UsageWho): Reply | null => {
    if (method !== "GET") return null;
    if (path === "/ai/margins") return who.platform ? reply(200, MARGINS) : reply(403, null);
    const feedback = path === "/ai/feedback/summary";
    if (path !== "/ai/usage/summary" && !feedback) return null;
    const scope = query.get("scope") ?? "mine";
    const group = query.get("group_by") ?? "day";
    const from = query.get("from") ?? "";
    const uses = usesOf(scope, who, query.get("user_id"));
    if (typeof uses === "number") return reply(uses, null);
    const frame = { scope, group_by: group, from, to: query.get("to") };
    if (feedback) {
      // The answers of the prompts are of another file (the versions of a prompt)
      if (group === "prompt") return null;
      const votes = { total: 8, useful: 7, not_useful: 1, useful_percent: 87.5 };
      return reply(200, { ...frame, prompt_key: null, totals: votes, rows: [] });
    }
    if (group === "prompt") return null;
    const platform = scope === "platform";
    if (group === "model" && !platform) return reply(403, null);
    const keyOf = KEYS[group];
    const groups = new Map<string | null, Use[]>();
    for (const one of uses) {
      const key = keyOf === undefined ? from : keyOf(one);
      groups.set(key, [...(groups.get(key) ?? []), one]);
    }
    const names = group === "organization" ? COMPANIES : group === "user" ? NAMES : {};
    const rows = [...groups]
      .map(([key, own]) => ({
        key,
        label: key === null ? null : (names[key] ?? null),
        ...sumOf(own, platform),
        // 3.2.5: the platform's own use is never charged; it says what it would cost
        ...(platform && key === null && (group === "organization" || group === "user")
          ? { credits_equivalent: 150 }
          : {}),
      }))
      .sort((a, b) => b.credits - a.credits);
    return reply(200, { ...frame, totals: sumOf(uses, platform), rows });
  };
  return { route };
}
