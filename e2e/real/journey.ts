import { expect, type Page } from "@playwright/test";
import type { Owner } from "./accounts";
import { dig, type Backend } from "./api";
import { TEST_PASSWORD, type Real } from "./fixtures";
import { adminToken, type PlanFixture } from "./platform";

/** What several journeys share: a session in one company, the money as the backend has it, and paying on the checkout. */

const rowsOf = (body: unknown): Record<string, unknown>[] => {
  const rows = dig(body, "data");
  return Array.isArray(rows) ? (rows as Record<string, unknown>[]) : [];
};

/** A short random tail, so a name is never the one of an earlier run. */
export const tail = (): string => Math.random().toString(36).slice(2, 7);

/** Signs in and enters ONE company (the person may have several): the access token of that session. */
export async function sessionIn(api: Backend, email: string, orgId: string): Promise<string> {
  const { access } = await api.signIn(email, TEST_PASSWORD);
  const entered = await enter(api, access, orgId);
  if (entered === null) throw new Error("The company was not entered");
  return entered;
}

/** Enters a company with a session that exists. `null` when the backend refuses it (suspended, closed or paused). */
export async function enter(api: Backend, token: string, orgId: string): Promise<string | null> {
  const answer = await api.call("/me/organization", {
    method: "POST",
    token,
    body: { organization_id: orgId },
  });
  const inside = dig(answer.body, "data", "access_token");
  return answer.status === 200 && typeof inside === "string" ? inside : null;
}

export interface Charge {
  id: number;
  amount: number;
  status: string;
  purpose: string;
}

const chargeOf = (row: Record<string, unknown>): Charge => ({
  id: Number(row.id),
  amount: Number(row.amount),
  status: String(row.status),
  purpose: String(row.purpose),
});

/** The payments of the person of a session (`/me/payments` is of the person, in every company), the oldest first. */
export async function charges(api: Backend, token: string): Promise<Charge[]> {
  const answer = await api.checked("/me/payments?size=50", { token });
  return rowsOf(answer.body).map(chargeOf).reverse();
}

/** The payments a person made, read by the platform: it works when nobody can enter the company. */
export async function chargesOfPayer(real: Real, userId: string): Promise<Charge[]> {
  const answer = await real.api.checked(`/payments?size=50&user_id=${encodeURIComponent(userId)}`, {
    token: await adminToken(real),
  });
  return rowsOf(answer.body).map(chargeOf).reverse();
}

export const paid = (list: readonly Charge[]): Charge[] =>
  list.filter((item) => item.status === "succeeded");

/**
 * The charges that went through, in order, and the receipt of each one with the same amount: what the screen said has to
 * be what was paid and what the receipt says.
 */
export async function expectPaid(api: Backend, token: string, amounts: number[]): Promise<void> {
  const done = paid(await charges(api, token));
  expect(done.map((item) => item.amount)).toEqual(amounts);
  const receipts = async () => {
    const answer = await api.checked("/me/receipts?size=50", { token });
    return new Map(rowsOf(answer.body).map((row) => [Number(row.payment_id), Number(row.total)]));
  };
  await expect
    .poll(async () => {
      const totals = await receipts();
      return done.map((item) => totals.get(item.id));
    })
    .toEqual(amounts);
}

/** An amount in cents as the English screens write it: `$20`, `$33.50`. */
export const usd = (cents: number): string =>
  new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: "USD",
    minimumFractionDigits: cents % 100 === 0 ? 0 : 2,
  }).format(cents / 100);

/** Pays the checkout on the screen with a card of the fake provider. */
export async function payWithCard(page: Page, card = "Card that works"): Promise<void> {
  await page.getByTestId("test-cards").getByRole("combobox").click();
  await page.getByRole("option", { name: card }).click();
  await page.getByTestId("checkout-pay").click();
}

export const planCard = (page: Page, code: string) =>
  page.locator(`[data-testid="choose-card"][data-plan="${code}"]`);

/** What the platform earns with one plan now. A plan nobody pays is not in the list. */
export async function incomeOf(
  real: Real,
  plan: PlanFixture,
): Promise<{ subscribers: number; mrr: number }> {
  const answer = await real.api.checked("/subscriptions/metrics", {
    token: await adminToken(real),
  });
  const plans = dig(answer.body, "data", "plans");
  const row = (Array.isArray(plans) ? (plans as unknown[]) : []).find(
    (item) => dig(item, "plan_code") === plan.code,
  );
  return {
    subscribers: Number(dig(row, "subscribers") ?? 0),
    mrr: Number(dig(row, "mrr", "USD") ?? 0),
  };
}

/** The platform gives a plan with no end through the backend (the screen of it is in `gift.spec.ts`). */
export async function givePlan(real: Real, orgId: string, plan: PlanFixture): Promise<void> {
  const answer = await real.api.call("/subscriptions", {
    method: "POST",
    token: await adminToken(real),
    body: { organization_id: orgId, plan_code: plan.code, forever: true },
  });
  if (answer.status !== 200 && answer.status !== 201)
    throw new Error(`The plan was not given (${answer.status})`);
}

/** A person with an account joins a company as a member with the token of an invitation, through the backend. */
export async function joinCompany(real: Real, owner: Owner, email: string): Promise<void> {
  const { api } = real;
  const token = await sessionIn(api, owner.email, owner.orgId);
  const invited = await api.call("/organization_invitation/add", {
    method: "POST",
    token,
    body: { email, role_code: "CUSTOMER", send_email: false },
  });
  const invitation = dig(invited.body, "data", "token");
  if (invited.status !== 200 || typeof invitation !== "string")
    throw new Error(`The invitation answered ${invited.status}`);
  const guest = await api.signIn(email, TEST_PASSWORD);
  const joined = await api.call("/organization_invitation/accept", {
    method: "POST",
    token: guest.access,
    body: { token: invitation },
  });
  if (joined.status !== 200) throw new Error(`The invitation was not accepted (${joined.status})`);
}
