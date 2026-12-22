import { expect, test, type APIRequestContext } from "@playwright/test";
import { E2E } from "./env";
import { USERS, mockCalls, open, resetMock, signIn, visible } from "./helpers";

/** The link of an invitation email (backend 2.1j). */
const INVITATION_PATH = "/accept-invitation/inv-unproven-token-abcdefghij";
const ACCOUNTS = {
  member: "mia.member@example.com",
  owner1: "omar.owner@example.com",
  closer: "carl.closer@example.com",
  noCompany: "nora.nocompany@example.com",
  invited: "ivan.invited@example.com",
  waiting: "wes.waiting@example.com",
  superMulti: "sue.super@example.com",
} as const;

test.beforeEach(async ({ request }) => {
  await resetMock(request);
});

const DAY = 86_400_000;
/** Schedules the closing of Hooli (the company of Carl) for a day that many days from now. */
const scheduleHooli = async (request: APIRequestContext, inDays: number) => {
  const response = await request.post(`${E2E.mockUrl}/__paid_until`, {
    data: {
      id: "org-5",
      paid_until: new Date(Date.now() + inDays * DAY).toISOString(),
      schedule: true,
    },
  });
  expect(response.ok()).toBe(true);
};

const switcher = (page: Parameters<typeof visible>[0], company: string) =>
  visible(page, "button", `Company: ${company}`);

test.describe("companies", () => {
  test("a new account creates its company in one step", async ({ page }) => {
    await signIn(page, ACCOUNTS.noCompany);
    await expect(page).toHaveURL(/\/welcome$/);
    await expect(page.getByRole("heading", { name: "Create your company" })).toBeVisible();
    await page.getByLabel("Company name", { exact: true }).fill("Nova Labs");
    await page.getByRole("button", { name: "Create company" }).click();
    await expect(page).toHaveURL(/\/app$/);
    await expect(switcher(page, "Nova Labs")).toBeVisible();
  });

  test("an account that may not create companies waits for an invitation", async ({ page }) => {
    await signIn(page, ACCOUNTS.waiting);
    await expect(page).toHaveURL(/\/welcome$/);
    await expect(page.getByRole("heading", { name: "Waiting for an invitation" })).toBeVisible();
    await expect(page.getByLabel("Company name", { exact: true })).toHaveCount(0);
  });

  test("the invitations of the account are listed above the form and joined by id", async ({
    page,
    request,
  }) => {
    await signIn(page, ACCOUNTS.invited);
    await expect(page).toHaveURL(/\/welcome$/);
    const rows = page.getByTestId("my-invitation");
    await expect(rows).toHaveCount(2);
    const first = rows.first();
    await expect(first).toContainText("Acme Inc.");
    await expect(first).toContainText("Olga Owner invited you as Member");
    await expect(first).toContainText("Expires");
    // A role without a name shows its code
    await expect(rows.nth(1)).toContainText("Omar Owner invited you as member");
    // The list sits above the form to create a company
    const listBox = await rows.first().boundingBox();
    const formBox = await page.getByLabel("Company name", { exact: true }).boundingBox();
    expect(listBox!.y).toBeLessThan(formBox!.y);
    await first.getByRole("button", { name: "Join Acme Inc." }).click();
    await expect(page).toHaveURL(/\/app$/);
    await expect(switcher(page, "Acme Inc.")).toBeVisible();
    const calls = await mockCalls(request);
    expect(calls.some((call) => call.path === "/me/invitations/12/accept")).toBe(true);
    expect(calls.filter((call) => call.path === "/me/organization")).toHaveLength(1);
  });

  test("an invitation that cannot be joined says why with the text of its code", async ({
    page,
  }) => {
    await signIn(page, ACCOUNTS.invited);
    const full = page.getByTestId("my-invitation").nth(1);
    await full.getByRole("button", { name: "Join Initech" }).click();
    await expect(full.getByRole("alert")).toContainText("no free seats (10 of 10 in use)");
    await expect(page).toHaveURL(/\/welcome$/);
    expect(await page.locator("body").innerText()).not.toContain("INTERNAL-ONLY");
  });

  test("an account with an email not proven sees no list, but the link of the email works", async ({
    page,
  }) => {
    await signIn(page, ACCOUNTS.waiting);
    await expect(page).toHaveURL(/\/welcome$/);
    await expect(page.getByTestId("my-invitation")).toHaveCount(0);
    await expect(page.getByTestId("link-invitation")).toHaveCount(0);
    await page.goto(INVITATION_PATH);
    await expect(page).toHaveURL(/\/welcome$/);
    await expect(
      page.getByRole("heading", { name: "You were invited to Acme Inc." }),
    ).toBeVisible();
    await page.getByRole("button", { name: "Join Acme Inc." }).click();
    await expect(page).toHaveURL(/\/app$/);
    await expect(switcher(page, "Acme Inc.")).toBeVisible();
  });

  test("the link of an invitation for somebody else says whose it is, and comes back after signing in", async ({
    page,
  }) => {
    await signIn(page, ACCOUNTS.member);
    await page.goto(INVITATION_PATH);
    const card = page.getByTestId("link-invitation");
    await expect(card).toContainText("You were invited to Acme Inc.");
    await expect(card).toContainText("w***@example.com");
    await expect(card.getByRole("button", { name: /^Join/ })).toHaveCount(0);
    // They came only for the invitation: no form to start another company, and a way back to their own
    await expect(page.getByLabel("Company name", { exact: true })).toHaveCount(0);
    await expect(page.getByRole("button", { name: /^Stay in/ })).toBeVisible();
    await card.getByRole("button", { name: "Use another account" }).click();
    await expect(page).toHaveURL(/\/sign-in/);
    // The link is not lost on the way: whoever signs in lands on it, not on their own start page
    await signIn(page, ACCOUNTS.member);
    await expect(page).toHaveURL(/\/welcome$/);
  });

  test("a proven account that opens the link of its invitation sees it once, in the list", async ({
    page,
  }) => {
    await signIn(page, ACCOUNTS.invited);
    await page.goto("/accept-invitation/inv-good-token-abcdefghijkl");
    await expect(page).toHaveURL(/\/welcome$/);
    await expect(page.getByTestId("my-invitation")).toHaveCount(2);
    await expect(page.getByTestId("link-invitation")).toHaveCount(0);
  });

  test("an account that created its own company reaches its invitations from the switcher and joins one", async ({
    page,
  }) => {
    await signIn(page, ACCOUNTS.invited);
    await expect(page).toHaveURL(/\/welcome$/);
    await page.getByLabel("Company name", { exact: true }).fill("Ivan Labs");
    await page.getByRole("button", { name: "Create company" }).click();
    await expect(page).toHaveURL(/\/app$/);
    // A discreet dot on the button, with a name a screen reader can read
    await expect(
      visible(page, "button", "Company: Ivan Labs. 2 pending invitations"),
    ).toBeVisible();
    await expect(page.getByTestId("invitations-dot").and(page.locator(":visible"))).toHaveCount(1);
    await switcher(page, "Ivan Labs").click();
    const entry = page.getByRole("menuitem", { name: /Pending invitations/ });
    await expect(entry).toContainText("2");
    await entry.click();
    // The entry of the switcher leads to the tab Companies of the account, at the invitations
    await expect(page).toHaveURL(/\/account\/companies#invitations$/);
    await expect(
      page.getByRole("link", { name: "Companies (2 pending invitations)" }),
    ).toHaveAttribute("aria-current", "page");
    await expect(page.getByTestId("tab-badge")).toHaveText("2");
    await expect(page.getByRole("heading", { name: "Pending invitations (2)" })).toBeVisible();
    const rows = page.getByTestId("my-invitation");
    await expect(rows).toHaveCount(2);
    await rows.first().getByRole("button", { name: "Join Acme Inc." }).click();
    await expect(page).toHaveURL(/\/app$/);
    await expect(switcher(page, "Acme Inc.")).toBeVisible();
    // Account, Companies: both companies, the current one marked, and one invitation still waits
    await open(page, "/account");
    await page.getByRole("link", { name: "Companies (1 pending invitation)" }).click();
    await expect(page).toHaveURL(/\/account\/companies$/);
    const mine = page.getByTestId("my-company");
    await expect(mine).toHaveCount(2);
    await expect(mine.filter({ hasText: "Acme Inc." })).toContainText("Current");
    await expect(mine.filter({ hasText: "Acme Inc." }).getByRole("button")).toHaveCount(0);
    await expect(mine.filter({ hasText: "Ivan Labs" })).toContainText("Owner");
    await expect(page.getByRole("heading", { name: "Pending invitations (1)" })).toBeVisible();
    // Enter changes the company, as the switcher does
    await page.getByRole("button", { name: "Enter Ivan Labs" }).click();
    await expect(page).toHaveURL(/\/app$/);
    await expect(switcher(page, "Ivan Labs")).toBeVisible();
  });

  test("an account without invitations has no entry, no dot, no number and a short line", async ({
    page,
  }) => {
    await signIn(page, ACCOUNTS.owner1);
    await open(page, "/app");
    await expect(page.getByTestId("invitations-dot")).toHaveCount(0);
    await switcher(page, "Initech").click();
    await expect(page.getByRole("menuitem", { name: /Pending invitations/ })).toHaveCount(0);
    await page.keyboard.press("Escape");
    await open(page, "/account");
    await page.getByRole("link", { name: "Companies", exact: true }).click();
    await expect(page).toHaveURL(/\/account\/companies$/);
    await expect(page.getByTestId("tab-badge")).toHaveCount(0);
    await expect(page.getByTestId("no-invitations")).toHaveText("You have no pending invitations.");
    await expect(page.getByTestId("my-company")).toContainText("Initech");
    await expect(page.getByTestId("my-company")).toContainText("Current");
    // The page of the old route is gone
    expect((await page.request.get("/invitations")).status()).toBe(404);
  });

  test("a single-tenant account has no Companies tab and the route is a 404", async ({ page }) => {
    await signIn(page, USERS.client);
    await open(page, "/account");
    await expect(page.getByRole("link", { name: "Security" })).toBeVisible();
    await expect(page.getByRole("link", { name: /Companies/ })).toHaveCount(0);
    const response = await page.goto("/account/companies");
    expect(response?.status()).toBe(404);
  });
  test("the closing notice has an X that hides it for that date, and it stays hidden on reload", async ({
    page,
    request,
  }) => {
    await scheduleHooli(request, 30);
    await signIn(page, ACCOUNTS.closer);
    await open(page, "/app");
    const banner = page.getByTestId("closing-banner");
    await expect(banner).toContainText("Hooli closes on");
    // The undo button stays next to the X
    await expect(banner.getByRole("button", { name: "Undo closing" })).toBeVisible();
    await banner.getByRole("button", { name: "Hide notice" }).click();
    await expect(banner).toHaveCount(0);
    await page.reload();
    await expect(page.getByTestId("closing-banner")).toHaveCount(0);
    await open(page, "/org/settings");
    await expect(page.getByTestId("closing-banner")).toHaveCount(0);
    // The danger zone keeps telling the state
    await expect(page.getByRole("heading", { name: "Danger zone" })).toBeVisible();
    await expect(page.getByTestId("close-scheduled")).toBeVisible();
    // Another closing date brings the notice back
    await scheduleHooli(request, 40);
    await open(page, "/app");
    await expect(page.getByTestId("closing-banner")).toContainText("Hooli closes on");
  });

  test("in the last 7 days before the closing the notice has no X", async ({ page, request }) => {
    await scheduleHooli(request, 3);
    await signIn(page, ACCOUNTS.closer);
    await open(page, "/app");
    const banner = page.getByTestId("closing-banner");
    await expect(banner).toContainText("Hooli closes on");
    await expect(banner.getByRole("button", { name: "Undo closing" })).toBeVisible();
    await expect(banner.getByRole("button", { name: "Hide notice" })).toHaveCount(0);
  });

  test("switching company changes it once, without a loop", async ({ page, request }) => {
    await signIn(page, USERS.owner);
    await open(page, "/app");
    await switcher(page, "Acme Inc.").click();
    await expect(page.getByRole("menuitemradio", { name: /Acme Inc\./ })).toBeChecked();
    await page.getByRole("menuitemradio", { name: /Globex/ }).click();
    await expect(switcher(page, "Globex")).toBeVisible();
    await expect(page).toHaveURL(/\/app$/);
    const switches = (await mockCalls(request)).filter((call) => call.path === "/me/organization");
    expect(switches).toHaveLength(1);
  });

  test("creating from the switcher works until the limit, then the limit is told", async ({
    page,
  }) => {
    await signIn(page, ACCOUNTS.owner1);
    await open(page, "/app");
    await switcher(page, "Initech").click();
    await page.getByRole("menuitem", { name: "New company" }).click();
    await page.getByRole("dialog").getByLabel("Company name", { exact: true }).fill("Second Co");
    await page.getByRole("dialog").getByRole("button", { name: "Create company" }).click();
    await expect(switcher(page, "Second Co")).toBeVisible();
    await switcher(page, "Second Co").click();
    await expect(page.getByTestId("company-limit").first()).toContainText(
      "reached the limit of companies",
    );
    await expect(page.getByRole("menuitem", { name: "New company" })).toHaveCount(0);
  });

  test("an account that may not create companies has no button and no limit notice", async ({
    page,
  }) => {
    await signIn(page, ACCOUNTS.member);
    await open(page, "/app");
    await switcher(page, "Acme Inc.").click();
    await expect(page.getByRole("menuitem", { name: "New company" })).toHaveCount(0);
    await expect(page.getByTestId("company-limit")).toHaveCount(0);
  });

  test("closing is scheduled with a typed name in line, shows a banner everywhere, and can be undone", async ({
    page,
  }) => {
    await signIn(page, ACCOUNTS.closer);
    await open(page, "/org/settings");
    await expect(page.getByRole("heading", { name: "Danger zone" })).toBeVisible();
    const effects = page.getByTestId("close-effects");
    await expect(effects).toContainText("It closes on");
    await expect(effects).toContainText("Charges stop today");
    await expect(effects).toContainText("credits are lost");
    await expect(effects).toContainText("The data is kept");
    // The confirmation is a card in line, not a dialog
    await expect(page.getByRole("dialog")).toHaveCount(0);
    const confirm = page.getByRole("button", { name: /^Schedule closing for/ });
    await expect(confirm).toBeDisabled();
    await page.getByLabel("Type Hooli to confirm", { exact: true }).fill("Hoo");
    await expect(confirm).toBeDisabled();
    await page.getByLabel("Type Hooli to confirm", { exact: true }).fill("Hooli");
    await expect(confirm).toBeEnabled();
    await confirm.click();
    const scheduled = page.getByTestId("close-scheduled");
    await expect(scheduled).toContainText("Closing scheduled");
    await expect(scheduled).toContainText("days left");
    await open(page, "/app");
    const banner = page.getByTestId("closing-banner");
    await expect(banner).toContainText("Hooli closes on");
    await expect(banner).toContainText("Charges stopped.");
    await banner.getByRole("button", { name: "Undo closing" }).click();
    await expect(banner).toHaveCount(0);
  });

  test("a member sees the closing banner without the undo button, and no extra preview call", async ({
    page,
    request,
  }) => {
    await signIn(page, USERS.owner);
    await open(page, "/org/settings");
    await expect(page.getByRole("heading", { name: "Danger zone" })).toBeVisible();
    await page.getByLabel("Type Acme Inc. to confirm", { exact: true }).fill("Acme Inc.");
    await page.getByRole("button", { name: /^Schedule closing for/ }).click();
    await expect(page.getByTestId("close-scheduled")).toBeVisible();
    await page.context().clearCookies();

    await signIn(page, ACCOUNTS.member);
    const before = (await mockCalls(request)).filter(
      (call) => call.path === "/organization/close_preview",
    ).length;
    await open(page, "/app");
    const banner = page.getByTestId("closing-banner");
    await expect(banner).toContainText("Acme Inc. closes on");
    await expect(banner.getByRole("button", { name: "Undo closing" })).toHaveCount(0);
    await open(page, "/org/settings");
    await expect(page.getByTestId("closing-banner")).toBeVisible();
    const after = (await mockCalls(request)).filter(
      (call) => call.path === "/organization/close_preview",
    ).length;
    expect(after).toBe(before);
  });

  test("a member leaves the company and goes back to sign in", async ({ page }) => {
    await signIn(page, ACCOUNTS.member);
    await open(page, "/org/settings");
    await expect(page.getByRole("heading", { name: "Danger zone" })).toBeVisible();
    await expect(page.getByRole("button", { name: /^Schedule closing/ })).toHaveCount(0);
    await page.getByRole("button", { name: "Leave company" }).click();
    await page.getByRole("dialog").getByRole("button", { name: "Leave", exact: true }).click();
    await expect(page).toHaveURL(/\/sign-in/);
    await expect(page.getByText("You are no longer in that company")).toBeVisible();
  });

  test("the owner does not leave: the danger zone only offers to close", async ({ page }) => {
    await signIn(page, USERS.owner);
    await open(page, "/org/settings");
    // General and Danger zone are sections one below the other, not a second row of tabs
    await expect(page.getByRole("heading", { name: "General" })).toBeVisible();
    await expect(page.getByRole("heading", { name: "Danger zone" })).toBeVisible();
    await expect(page.getByTestId("danger-section")).toContainText("Careful");
    await expect(page.getByRole("tab")).toHaveCount(0);
    await expect(
      page.getByRole("button", { name: /^Schedule closing|^Close now/ }).first(),
    ).toBeVisible();
    await expect(page.getByRole("button", { name: "Leave company" })).toHaveCount(0);
  });

  test("the super admin sees every company and a member does not", async ({ page }) => {
    await signIn(page, ACCOUNTS.superMulti);
    await open(page, "/platform/organizations");
    await expect(page.getByRole("cell", { name: "Acme Inc.", exact: true })).toBeVisible();
    await expect(page.getByRole("cell", { name: "Hooli", exact: true })).toBeVisible();
    await visible(page, "button", "Company: The platform").click();
    await expect(page.getByRole("menuitem", { name: "All companies" })).toBeVisible();
    await page.context().clearCookies();

    await signIn(page, ACCOUNTS.member);
    await open(page, "/platform/organizations");
    await expect(page.getByText("You don't have access")).toBeVisible();
    await switcher(page, "Acme Inc.").click();
    await expect(page.getByRole("menuitem", { name: "All companies" })).toHaveCount(0);
  });

  test("a form error shows the text of its code, never the info or the field name", async ({
    page,
  }) => {
    await signIn(page, ACCOUNTS.noCompany);
    await expect(page).toHaveURL(/\/welcome$/);
    await page.getByLabel("Company name", { exact: true }).fill("Duplicate Co");
    await page.getByRole("button", { name: "Create company" }).click();
    await expect(page.getByText("Company name is already taken.")).toBeVisible();
    await page.getByLabel("Company name", { exact: true }).fill("Weird Co");
    await page.getByRole("button", { name: "Create company" }).click();
    await expect(page.getByText("Company name is not valid.")).toBeVisible();
    const body = (await page.locator("body").innerText()) + (await page.content());
    expect(body).not.toContain("INTERNAL-ONLY");
    expect(body).not.toContain("uq_organizations_name");
  });
});
