import { createRequire } from "node:module";
import path from "node:path";
import { expect } from "@playwright/test";
import { dig } from "./api";
import type { Real } from "./fixtures";
import { adminToken } from "./platform";

/**
 * Time for the tests of the renewals. Nobody can wait a month, so a test moves the end of ITS OWN period to a moment ago
 * and lets the maintenance job of the backend do the rest (every minute in this suite, see `config.ts`).
 *
 * The end of a period moves with the route of the platform. Only two things have no route: the day a renewal first failed
 * and the card saved by the provider. Those change with one `UPDATE` of the row of the test, and only in a test database.
 */

/** Longer than one round of the job (a minute) and the queue behind it. */
export const JOB_WAIT = { timeout: 130_000, intervals: [2_000] };

/** The time a test with `rounds` of the job may take. */
export const withJob = (rounds: number): number => 120_000 + rounds * 130_000;

const RUNNING = ["trialing", "active", "past_due"];

/** The subscription a company has now, as the platform sees it, or `null`. */
export async function subscriptionOf(
  real: Real,
  orgId: string,
): Promise<Record<string, unknown> | null> {
  const answer = await real.api.checked(`/subscriptions?organization_id=${orgId}&size=50`, {
    token: await adminToken(real),
    contractPath: "/subscriptions",
  });
  const rows = dig(answer.body, "data");
  const list = Array.isArray(rows) ? (rows as Record<string, unknown>[]) : [];
  return list.find((row) => RUNNING.includes(String(row.status))) ?? null;
}

/** The period of the company ended a second ago. The job sees it in its next round. */
export async function endPeriod(real: Real, orgId: string): Promise<void> {
  const current = await subscriptionOf(real, orgId);
  if (current === null) throw new Error("The company has no subscription to move");
  const answer = await real.api.call(`/subscriptions/${String(current.id)}`, {
    method: "PUT",
    token: await adminToken(real),
    body: { current_period_end: new Date(Date.now() - 1_000).toISOString() },
  });
  if (answer.status !== 200)
    throw new Error(
      `The period was not moved (${answer.status}): ${JSON.stringify(answer.body).slice(0, 300)}`,
    );
}

/** Waits until the subscription of the company is in a state (`null`: it has none any more). */
export async function waitForStatus(
  real: Real,
  orgId: string,
  status: string | null,
  wait = JOB_WAIT,
): Promise<void> {
  await expect
    .poll(async () => {
      const current = await subscriptionOf(real, orgId);
      return current === null ? null : current.status;
    }, wait)
    .toBe(status);
}

/** Waits until a new period is running: the job renewed it. */
export async function waitForRenewal(real: Real, orgId: string): Promise<void> {
  await expect
    .poll(async () => {
      const current = await subscriptionOf(real, orgId);
      const end = Date.parse(String(current?.current_period_end));
      return current?.status === "active" && end > Date.now() + 86_400_000;
    }, JOB_WAIT)
    .toBe(true);
}

interface Connection {
  execute(sql: string, values: (string | number)[]): Promise<[{ affectedRows: number }, unknown]>;
  end(): Promise<void>;
}
interface Driver {
  createConnection(options: Record<string, string | number>): Promise<Connection>;
}

/** One `UPDATE` of the running subscription of a company of this run. The text of the change is always of this file. */
async function change(real: Real, orgId: string, set: string, value: string | number) {
  const { backendDir, backendEnv } = real.settings;
  const database = backendEnv.TENSHI_DB_NAME ?? "";
  if (!/e2e/.test(database)) throw new Error("This is not a database of the end-to-end tests");
  const current = await subscriptionOf(real, orgId);
  if (current === null) throw new Error("The company has no subscription to change");
  // The driver of the backend: the web has no database and needs none
  const load = createRequire(path.join(backendDir, "package.json"));
  const driver = load("mysql2/promise") as Driver;
  const connection = await driver.createConnection({
    host: backendEnv.TENSHI_DB_HOST ?? "localhost",
    port: Number(backendEnv.TENSHI_DB_PORT ?? 3306),
    user: backendEnv.TENSHI_DB_USER ?? "",
    password: backendEnv.TENSHI_DB_PASSWORD ?? "",
    database,
  });
  try {
    const [done] = await connection.execute(
      `UPDATE subscriptions SET ${set} WHERE id = ? AND tenant_id = ?`,
      [value, Number(current.id), orgId],
    );
    if (done.affectedRows !== 1) throw new Error("The row of the test was not found");
  } finally {
    await connection.end();
  }
}

/** The saved card stops working: the next charge with it is declined. */
export const breakSavedCard = (real: Real, orgId: string): Promise<void> =>
  change(real, orgId, "payment_method_ref = ?", "fake_tok_decline");

/** The renewal failed `days` earlier than it did. */
export const ageFailure = (real: Real, orgId: string, days: number): Promise<void> =>
  change(real, orgId, "past_due_since = DATE_SUB(past_due_since, INTERVAL ? DAY)", days);
