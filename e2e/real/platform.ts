import { acceptMissingTerms } from "./accounts";
import { dig } from "./api";
import type { Real } from "./fixtures";

/** A plan of the platform, made through the backend as the super admin. */
export interface PlanFixture {
  id: number;
  code: string;
  name: string;
  /** The ids of its prices, in the order they were given. */
  priceIds: number[];
}

/** One price of a plan: `amount` is in minor units (cents). */
export interface PriceSpec {
  amount: number;
  interval: "month" | "year";
  trialDays?: number;
  /** The amount is for one person, and the company chooses how many. */
  perSeat?: boolean;
}

/**
 * The access token of the super admin of the settings file (a new sign-in each time: the tokens do not last). The super
 * admin that `npm run setup` makes has accepted nothing yet: the first time, the terms are accepted here, as the person
 * would on the screen the web shows.
 */
export async function adminToken(real: Real): Promise<string> {
  const { email, password } = real.settings.superAdmin;
  const { access } = await real.api.signIn(email, password);
  await acceptMissingTerms(real.api, access);
  return access;
}

/** Makes a public plan with its prices. The code carries the run, so two runs never meet. */
export async function createPlan(
  real: Real,
  spec: {
    label: string;
    prices: PriceSpec[];
    /** The limits by metric (`{ client_workspaces: 3 }`) and the features (`["branding", "white_label"]`). */
    limits?: Record<string, number>;
    features?: string[];
  },
): Promise<PlanFixture> {
  const { api } = real;
  const token = await adminToken(real);
  // A short random tail: a worker that restarts after a failure makes its plans again with other codes
  const unique = Math.random().toString(36).slice(2, 6);
  const code = `e2e-${real.settings.runId}-${spec.label}-${unique}`;
  const name = `E2E ${spec.label} ${unique}`;
  const plan = await api.call("/plan/add", {
    method: "POST",
    token,
    body: {
      code,
      name,
      description: "A plan made by the end-to-end tests.",
      is_public: true,
      is_default: false,
      limits: spec.limits ?? {},
      features: spec.features ?? [],
      credits: {},
    },
  });
  const id = dig(plan.body, "data", "id");
  if (plan.status !== 200 || typeof id !== "number")
    throw new Error(
      `The plan was not created (${plan.status}): ${JSON.stringify(plan.body).slice(0, 300)}`,
    );
  const priceIds: number[] = [];
  for (const price of spec.prices) {
    const added = await api.call("/plan_price/add", {
      method: "POST",
      token,
      body: {
        plan_id: id,
        type: "recurring",
        amount: price.amount,
        currency: "USD",
        interval: price.interval,
        interval_count: 1,
        trial_days: price.trialDays ?? 0,
        per_seat: price.perSeat ?? false,
      },
    });
    const priceId = dig(added.body, "data", "id");
    if (added.status !== 200 || typeof priceId !== "number")
      throw new Error(
        `A price was not created (${added.status}): ${JSON.stringify(added.body).slice(0, 300)}`,
      );
    priceIds.push(priceId);
  }
  return { id, code, name, priceIds };
}

/** The plans the paths share: made once for the process, so each path does not make its own. */
export interface SharedPlans {
  /** $20 a month, no trial. */
  basic: PlanFixture;
  /** $50 a month, no trial: the one to move up to. */
  top: PlanFixture;
  /** $15 a month with 7 days of free trial, and $150 a year with none. */
  trial: PlanFixture;
}

let shared: Promise<SharedPlans> | null = null;

export function sharedPlans(real: Real): Promise<SharedPlans> {
  shared ??= (async () => {
    const basic = await createPlan(real, {
      label: "basic",
      prices: [{ amount: 2000, interval: "month" }],
    });
    const top = await createPlan(real, {
      label: "top",
      prices: [{ amount: 5000, interval: "month" }],
    });
    const trial = await createPlan(real, {
      label: "trial",
      prices: [
        { amount: 1500, interval: "month", trialDays: 7 },
        { amount: 15000, interval: "year" },
      ],
    });
    return { basic, top, trial };
  })();
  // A failure is not kept: the next test tries again
  shared.catch(() => {
    shared = null;
  });
  return shared;
}

/**
 * Stops selling every plan the tests made (they all start with `e2e-`). Archived, never deleted. Returns how many. Only the
 * plans on sale are read, page after page: the archived ones of earlier runs pile up and must not hide the new ones.
 */
export async function archiveTestPlans(real: Real): Promise<number> {
  const token = await adminToken(real);
  let archived = 0;
  for (let page = 1; page <= 50; page++) {
    const list = await real.api.call(`/plan/get_all?size=100&page=${page}&status=active&q=e2e-`, {
      token,
    });
    const rows = dig(list.body, "data");
    const found = Array.isArray(rows) ? (rows as unknown[]) : [];
    let done = 0;
    for (const row of found) {
      const code = dig(row, "code");
      const id = dig(row, "id");
      if (typeof code !== "string" || !code.startsWith("e2e-") || typeof id !== "number") continue;
      if (dig(row, "status") === "archived") continue;
      const answer = await real.api.call(`/plan/archive?id=${id}`, {
        method: "POST",
        token,
        body: {},
      });
      if (answer.status === 200) done += 1;
    }
    archived += done;
    // An archived plan leaves the list, so the same page is read again until nothing more is archived
    if (found.length === 0) break;
    if (done > 0) page -= 1;
    else if (found.length < 100) break;
  }
  return archived;
}

/** Stops selling a plan (it is archived, never deleted: the people who have it keep it). */
export async function archivePlan(real: Real, plan: PlanFixture): Promise<void> {
  const token = await adminToken(real);
  await real.api.call(`/plan/archive?id=${plan.id}`, { method: "POST", token, body: {} });
}
