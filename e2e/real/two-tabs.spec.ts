import type { Page } from "@playwright/test";
import { createOwner, subscribe, type Owner } from "./accounts";
import { dig } from "./api";
import { expect, test, type Real } from "./fixtures";
import { charges, expectPaid, payWithCard, sessionIn, tail } from "./journey";
import { sharedPlans } from "./platform";
import { subscriptionOf } from "./time";
import { open, signIn, visible } from "./ui";

/**
 * One person, two companies and two tabs of the same browser. The session is one for both tabs: when the second one goes
 * to the other company, no button of the first may act on it. The first tab hears nothing here (no message of the other
 * tab, no question to the server), so it is the server that has to say no.
 */
interface Pair {
  owner: Owner;
  first: { id: string; name: string };
  second: { id: string; name: string };
}

async function twoCompanies(real: Real): Promise<Pair> {
  const end = tail();
  const owner = await createOwner(real, `First ${end}`);
  const name = `Second ${end}`;
  const made = await real.api.call("/organization/add", {
    method: "POST",
    token: owner.token,
    body: { name },
  });
  const id = dig(made.body, "data", "id");
  if (made.status !== 200 || typeof id !== "string")
    throw new Error(`The second company was not created (${made.status})`);
  return { owner, first: { id: owner.orgId, name: owner.companyName }, second: { id, name } };
}

const switcher = (page: Page, company: string) => visible(page, "button", `Company: ${company}`);

/** Goes to a company with the switcher, when the tab is not in it yet. */
async function goTo(page: Page, from: string, to: string): Promise<void> {
  await expect(switcher(page, from).or(switcher(page, to))).toBeVisible();
  if ((await switcher(page, to).count()) > 0) return;
  await switcher(page, from).click();
  await page.getByRole("menuitemradio", { name: new RegExp(to) }).click();
  await expect(switcher(page, to)).toBeVisible();
}

/** The first tab stays at `path` of the first company, deaf, while the other tab goes to the second one. */
async function leaveBehind(page: Page, pair: Pair, path: string): Promise<Page> {
  await signIn(page, pair.owner.email, pair.owner.password);
  await open(page, "/app");
  await goTo(page, pair.second.name, pair.first.name);
  await page.addInitScript(() => {
    Object.defineProperty(window, "BroadcastChannel", {
      value: class {
        onmessage = null;
        postMessage(): void {
          /* Nobody hears it */
        }
      },
    });
  });
  await page.route("**/api/drawn-for", (route) => route.abort());
  await open(page, path);
  const other = await page.context().newPage();
  await open(other, "/app");
  await goTo(other, pair.first.name, pair.second.name);
  return other;
}

const changed = (page: Page) => page.getByRole("alertdialog");

/**
 * The button was refused. A tab that heard nothing cannot say where the session went, so it only offers to reload: the
 * page then shows the second company, and the person goes back to the first one with the switcher.
 */
async function refusedThenBack(page: Page, pair: Pair): Promise<void> {
  await expect(changed(page)).toContainText("Nothing was done or charged.");
  await changed(page).getByRole("button", { name: "Reload" }).click();
  await expect(changed(page)).toHaveCount(0);
  await goTo(page, pair.second.name, pair.first.name);
}

test("buying in a tab that fell behind charges no company, and going back buys for the right one", async ({
  page,
  real,
}) => {
  const { basic } = await sharedPlans(real);
  const pair = await twoCompanies(real);
  const price = String(basic.priceIds[0] ?? 0);
  await leaveBehind(page, pair, `/billing/checkout?kind=buy&plan=${basic.code}&price=${price}`);
  await payWithCard(page);
  const tokenOf = (id: string) => sessionIn(real.api, pair.owner.email, id);
  await refusedThenBack(page, pair);
  // `/me/payments` is of the person, in every company: nothing was charged, and no company got the plan
  expect(await charges(real.api, await tokenOf(pair.first.id))).toEqual([]);
  expect(await subscriptionOf(real, pair.first.id)).toBeNull();
  expect(await subscriptionOf(real, pair.second.id)).toBeNull();

  await open(page, `/billing/checkout?kind=buy&plan=${basic.code}&price=${price}`);
  await payWithCard(page);
  await expect(page.getByTestId("checkout-success")).toContainText("Payment confirmed");
  await expectPaid(real.api, await tokenOf(pair.first.id), [2000]);
  expect(await subscriptionOf(real, pair.first.id)).not.toBeNull();
  expect(await subscriptionOf(real, pair.second.id)).toBeNull();
});

test("an invitation of a tab that fell behind does not enter the other company", async ({
  page,
  real,
}) => {
  const pair = await twoCompanies(real);
  const guest = real.email();
  await leaveBehind(page, pair, "/org/invitations");
  const invitations = async (id: string): Promise<unknown[]> => {
    const token = await sessionIn(real.api, pair.owner.email, id);
    const answer = await real.api.checked("/organization_invitation/get_all", { token });
    const rows = dig(answer.body, "data");
    return (Array.isArray(rows) ? (rows as unknown[]) : []).map((row) => dig(row, "email"));
  };
  const field = page.getByLabel("Email", { exact: true });
  await field.fill(guest);
  await page.getByRole("button", { name: "Send invitation" }).click();
  await refusedThenBack(page, pair);
  expect(await invitations(pair.first.id)).toEqual([]);
  expect(await invitations(pair.second.id)).toEqual([]);

  await open(page, "/org/invitations");
  await field.fill(guest);
  await page.getByRole("button", { name: "Send invitation" }).click();
  await expect(page.getByRole("row", { name: new RegExp(guest) }).first()).toContainText("Pending");
  expect(await invitations(pair.first.id)).toEqual([guest]);
  expect(await invitations(pair.second.id)).toEqual([]);
});

test("canceling in a tab that fell behind cancels neither company", async ({ page, real }) => {
  const { basic } = await sharedPlans(real);
  const pair = await twoCompanies(real);
  const tokenOf = (id: string) => sessionIn(real.api, pair.owner.email, id);
  // Both pay, so a cancellation in the wrong one would show
  for (const company of [pair.first, pair.second])
    await subscribe(
      real.api,
      { ...pair.owner, orgId: company.id, token: await tokenOf(company.id) },
      { code: basic.code, priceId: basic.priceIds[0] ?? 0 },
    );
  const ending = async (id: string) => {
    const mine = await real.api.checked("/me/subscription", { token: await tokenOf(id) });
    return dig(mine.body, "data", "subscription", "cancel_at_period_end");
  };
  const other = await leaveBehind(page, pair, "/billing");
  const cancel = async () => {
    await page.getByRole("button", { name: "Cancel subscription" }).click();
    await page.getByRole("dialog").getByRole("button", { name: "Cancel subscription" }).click();
  };
  await cancel();
  await refusedThenBack(page, pair);
  expect(await ending(pair.first.id)).toBe(false);
  expect(await ending(pair.second.id)).toBe(false);

  await open(page, "/billing");
  await cancel();
  await expect(page.getByTestId("subscription-state")).toHaveAttribute("data-state", "ending");
  expect(await ending(pair.first.id)).toBe(true);
  expect(await ending(pair.second.id)).toBe(false);
  await other.close();
});
