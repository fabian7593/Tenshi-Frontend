import { expect, test, type APIRequestContext, type Browser, type Page } from "@playwright/test";
import { E2E } from "./env";
import { expectNoViolations } from "./axe";
import {
  THEMES,
  mockCalls,
  open,
  resetMock,
  signIn,
  submitSignIn,
  useTheme,
  visible,
} from "./helpers";

const ACCOUNTS = {
  platform: "sue.super@example.com",
  owner: "olga.owner@example.com",
  member: "mia.member@example.com",
} as const;

test.beforeEach(async ({ request }) => {
  await resetMock(request);
});

/** What the project allows as support, and minutes to move the clock of the visits forward. */
const supportControl = (
  request: APIRequestContext,
  data: { access?: "off" | "read" | "write"; advance_minutes?: number },
) => request.post(`${E2E.mockUrl}/__support`, { data });

/** Makes a person a member of one more company (a test of the selector needs a second one). */
const joinCompany = (request: APIRequestContext, email: string, id: string) =>
  request.post(`${E2E.mockUrl}/__member`, { data: { email, id, role: "member" } });

const switcher = (page: Page, company: string) => visible(page, "button", `Company: ${company}`);
const banner = (page: Page) => page.getByTestId("support-banner");
const overflow = (page: Page) =>
  page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);

/** A second browser: the member or the owner keeps working while the platform acts. */
async function otherPerson(browser: Browser, email: string) {
  const context = await browser.newContext({ baseURL: E2E.webOrigin });
  const page = await context.newPage();
  await signIn(page, email);
  return { page, context };
}

/** Opens a company in the console, enters it as support with a reason and waits for the company page. */
async function enterAsSupport(page: Page, id: string, reason = "Ticket 4821"): Promise<void> {
  await open(page, `/platform/organizations/${id}`);
  await page.getByRole("button", { name: "Enter as support" }).click();
  const dialog = page.getByRole("dialog");
  // The exact length of the visit comes from the backend (`saas.support_session_minutes`)
  await expect(dialog).toContainText("ends on its own after 60 minutes");
  await dialog.getByRole("textbox").fill(reason);
  await dialog.getByRole("button", { name: "Enter company" }).click();
  // `/org` only sends to its first tab: waiting for `/org` itself is a race with that redirect
  await expect(page).toHaveURL(/\/org\/members$/);
  await expect(banner(page)).toBeVisible();
}

test.describe("the console of the companies", () => {
  test("the platform searches, filters, opens and renames a company", async ({ page, request }) => {
    await signIn(page, ACCOUNTS.platform);
    await open(page, "/platform/organizations");
    await expect(page.getByRole("heading", { name: "Companies", exact: true })).toBeVisible();
    for (const name of ["Acme Inc.", "Globex", "Initech", "Hooli"])
      await expect(page.getByRole("cell", { name, exact: true })).toBeVisible();
    await expect(page.getByRole("cell", { name: "Active" }).first()).toBeVisible();

    // Search: the backend filters by name
    await page.getByRole("searchbox").fill("glob");
    await expect(page.getByRole("cell", { name: "Globex", exact: true })).toBeVisible();
    await expect(page.getByRole("cell", { name: "Hooli", exact: true })).toHaveCount(0);
    await expect(page).toHaveURL(/q=glob/);

    // Filter by status: nothing is suspended yet (a fresh page, so the menu is awake)
    await open(page, "/platform/organizations");
    await page.getByRole("combobox", { name: "Status" }).click();
    await page.getByRole("option", { name: "Suspended" }).click();
    await expect(page).toHaveURL(/status=suspended/);
    await expect(page.getByRole("heading", { name: "No results" })).toBeVisible();

    await open(page, "/platform/organizations");
    await page.getByRole("link", { name: "Hooli" }).click();
    await expect(page).toHaveURL(/\/platform\/organizations\/org-5$/);
    await expect(page.getByRole("heading", { name: "Hooli", level: 1 })).toBeVisible();
    await expect(page.getByTestId("company-plan-card")).toContainText("Pro");
    // No button to delete a company and none to add people
    await expect(
      page.getByRole("button", { name: /delete|add (a )?(person|member)/i }),
    ).toHaveCount(0);

    await page.getByRole("button", { name: "Rename" }).click();
    const dialog = page.getByRole("dialog");
    await dialog.getByLabel("Company name", { exact: true }).fill("Hooli Labs");
    await dialog.getByRole("button", { name: "Save name" }).click();
    await expect(page.getByRole("heading", { name: "Hooli Labs", level: 1 })).toBeVisible();
    const edits = (await mockCalls(request)).filter(
      (call) => call.method === "PUT" && call.path === "/organization/edit",
    );
    expect(edits.map((call) => call.status)).toEqual([200]);
  });

  test("a company admin does not see the console", async ({ page }) => {
    await signIn(page, ACCOUNTS.owner);
    await open(page, "/platform/organizations");
    await expect(page.getByText("You don't have access")).toBeVisible();
    await open(page, "/platform/organizations/org-1");
    await expect(page.getByText("You don't have access")).toBeVisible();
    await switcher(page, "Acme Inc.").click();
    await expect(page.getByRole("menuitem", { name: "All companies" })).toHaveCount(0);
  });

  test("a company that does not exist answers not found", async ({ page }) => {
    await signIn(page, ACCOUNTS.platform);
    const response = await page.goto("/platform/organizations/org-nope");
    expect(response?.status()).toBe(404);
  });
});

test.describe("suspending a company", () => {
  test("the member cannot enter and sees Suspended, the owner sees the reason, and reactivating gives it back", async ({
    page,
    browser,
    request,
  }) => {
    await joinCompany(request, ACCOUNTS.member, "org-3");
    const member = await otherPerson(browser, ACCOUNTS.member);
    await expect(switcher(member.page, "Acme Inc.")).toBeVisible();

    await signIn(page, ACCOUNTS.platform);
    await open(page, "/platform/organizations/org-1");
    await page.getByRole("button", { name: "Suspend" }).click();
    const dialog = page.getByRole("dialog");
    await expect(dialog).toContainText("Nobody in the company can enter");
    // The reason has 3 to 500 characters: a short one is refused with its own text
    await dialog.getByRole("textbox").fill("ab");
    await dialog.getByRole("button", { name: "Suspend company" }).click();
    await expect(dialog.getByText(/at least 3/i)).toBeVisible();
    await dialog.getByRole("textbox").fill("Unpaid invoice 2026-11");
    await dialog.getByRole("button", { name: "Suspend company" }).click();
    await expect(page.getByTestId("suspended-alert")).toContainText("Unpaid invoice 2026-11");
    await expect(page.getByRole("button", { name: "Reactivate" })).toBeVisible();
    await expect(page.getByRole("button", { name: "Suspend", exact: true })).toHaveCount(0);

    // The list tells it, and the filter finds it
    await open(page, "/platform/organizations?status=suspended");
    await expect(page.getByRole("cell", { name: "Acme Inc.", exact: true })).toBeVisible();
    await expect(page.getByRole("cell", { name: "Hooli", exact: true })).toHaveCount(0);

    // The member was inside: the next request takes them out, and in the other company they see it Suspended
    await member.page.goto("/org");
    await expect(member.page).toHaveURL(/\/sign-in/);
    await signIn(member.page, ACCOUNTS.member);
    await expect(switcher(member.page, "Initech")).toBeVisible();
    await switcher(member.page, "Initech").click();
    const item = member.page.getByRole("menuitemradio", { name: /Acme Inc\./ });
    await expect(item).toContainText("Suspended");
    await expect(item).toHaveAttribute("aria-disabled", "true");
    // A member is not told the reason
    await expect(item).not.toContainText("Unpaid invoice");
    await member.page.keyboard.press("Escape");
    await open(member.page, "/account/companies");
    await expect(member.page.getByText("Suspended")).toBeVisible();
    await expect(member.page.getByRole("button", { name: "Enter Acme Inc." })).toHaveCount(0);

    // The owner sees the reason, in the selector and in My account
    const owner = await otherPerson(browser, ACCOUNTS.owner);
    await expect(switcher(owner.page, "Globex")).toBeVisible();
    await switcher(owner.page, "Globex").click();
    await expect(owner.page.getByRole("menuitemradio", { name: /Acme Inc\./ })).toContainText(
      "Unpaid invoice 2026-11",
    );
    await owner.page.keyboard.press("Escape");
    await open(owner.page, "/account/companies");
    await expect(owner.page.getByTestId("suspended-reason")).toContainText(
      "Unpaid invoice 2026-11",
    );

    // Reactivate: one confirmation, and the company works again
    await open(page, "/platform/organizations/org-1");
    await page.getByRole("button", { name: "Reactivate" }).click();
    await page.getByRole("dialog").getByRole("button", { name: "Reactivate" }).click();
    await expect(page.getByTestId("suspended-alert")).toHaveCount(0);
    await expect(page.getByRole("button", { name: "Suspend", exact: true })).toBeVisible();
    await open(member.page, "/account/companies");
    await expect(member.page.getByRole("button", { name: "Enter Acme Inc." })).toBeVisible();
    await member.context.close();
    await owner.context.close();
  });

  test("whose only company is suspended lands on the welcome screen and is told why it cannot enter", async ({
    page,
    browser,
  }) => {
    /** The platform suspends [id] from its console. */
    const suspend = async (id: string, reason: string) => {
      await open(page, `/platform/organizations/${id}`);
      await page.getByRole("button", { name: "Suspend" }).click();
      await page.getByRole("dialog").getByRole("textbox").fill(reason);
      await page.getByRole("dialog").getByRole("button", { name: "Suspend company" }).click();
      await expect(page.getByTestId("suspended-alert")).toBeVisible();
    };
    await signIn(page, ACCOUNTS.platform);
    await suspend("org-1", "Unpaid invoice 2026-11");
    await suspend("org-3", "Abuse report 91");

    // A member: the notice, without the reason, and not the "waiting for an invitation" block
    const member = await otherPerson(browser, ACCOUNTS.member);
    await expect(member.page).toHaveURL(/\/welcome$/);
    const notice = member.page.getByTestId("welcome-suspended");
    await expect(notice).toContainText("Acme Inc. is suspended");
    await expect(notice).not.toContainText("Unpaid invoice");
    await expect(member.page.getByText("Waiting for an invitation")).toHaveCount(0);

    // The owner is told the reason
    const owner = await otherPerson(browser, "omar.owner@example.com");
    await expect(owner.page).toHaveURL(/\/welcome$/);
    await expect(owner.page.getByTestId("welcome-suspended")).toContainText(
      "Reason: Abuse report 91",
    );
    await member.context.close();
    await owner.context.close();
  });

  test("somebody else suspended it first: the 409 has its own text", async ({ page, browser }) => {
    await signIn(page, ACCOUNTS.platform);
    await open(page, "/platform/organizations/org-3");
    // The same page in a second window suspends it while this one still shows the button
    const other = await otherPerson(browser, ACCOUNTS.platform);
    await open(other.page, "/platform/organizations/org-3");
    await other.page.getByRole("button", { name: "Suspend" }).click();
    await other.page.getByRole("dialog").getByRole("textbox").fill("Abuse report 77");
    await other.page.getByRole("dialog").getByRole("button", { name: "Suspend company" }).click();
    await expect(other.page.getByTestId("suspended-alert")).toBeVisible();

    await page.getByRole("button", { name: "Suspend" }).click();
    await page.getByRole("dialog").getByRole("textbox").fill("Abuse report 78");
    await page.getByRole("dialog").getByRole("button", { name: "Suspend company" }).click();
    await expect(page.getByText("That company is already suspended.")).toBeVisible();
    await other.context.close();
  });
});

test.describe("closing from the console", () => {
  test("the platform previews, schedules and undoes the closing of another company", async ({
    page,
    request,
  }) => {
    const day = 86_400_000;
    await request.post(`${E2E.mockUrl}/__paid_until`, {
      data: { id: "org-5", paid_until: new Date(Date.now() + 20 * day).toISOString() },
    });
    await signIn(page, ACCOUNTS.platform);
    await open(page, "/platform/organizations/org-5");
    const section = page.getByTestId("danger-section");
    await expect(section.getByTestId("close-effects")).toBeVisible();
    await section.getByLabel("Type Hooli to confirm", { exact: true }).fill("Hooli");
    await section.getByRole("button", { name: /^Schedule closing for/ }).click();
    await expect(section.getByTestId("close-scheduled")).toBeVisible();
    await expect(page.getByText(/Closing on/)).toBeVisible();
    await section.getByRole("button", { name: "Undo closing" }).click();
    await expect(section.getByTestId("close-scheduled")).toHaveCount(0);
  });
});

test.describe("support visits", () => {
  test("a visit in read mode shows the banner, turns the changes off and ends with Leave support", async ({
    page,
  }) => {
    await signIn(page, ACCOUNTS.platform);
    await enterAsSupport(page, "org-1");
    await expect(banner(page)).toHaveAttribute("data-mode", "read");
    await expect(banner(page)).toContainText("You are in Acme Inc. as support");
    await expect(banner(page)).toContainText("view only");
    await expect(banner(page)).toContainText(/ends at \d/);
    await expect(banner(page)).toContainText("Ticket 4821");

    // The company is the one of the visit, with the permissions of the owner, and every change is off
    await open(page, "/org/settings");
    await expect(banner(page)).toBeVisible();
    await expect(page.getByText("Support mode: view only").first()).toBeVisible();
    await expect(page.getByRole("button", { name: "Save", exact: true })).toHaveCount(0);
    await open(page, "/org/members");
    await expect(banner(page)).toBeVisible();
    await open(page, "/org/invitations");
    await expect(banner(page)).toBeVisible();
    await expect(page.getByRole("button", { name: "Send invitation" })).toBeDisabled();

    await banner(page).getByRole("button", { name: "Leave support" }).click();
    await expect(page).toHaveURL(/\/platform\/organizations$/);
    await expect(banner(page)).toHaveCount(0);
  });

  test("a change forced in read mode is still refused by the server", async ({ page, request }) => {
    await signIn(page, ACCOUNTS.platform);
    await enterAsSupport(page, "org-1");
    await open(page, "/org/settings");
    // Somebody removes `readonly` in the browser's tools and sends the form
    const refused = await page.evaluate(() => {
      const input = document.querySelector<HTMLInputElement>('input[name="name"]');
      const form = input?.closest("form");
      if (!input || !form) return false;
      input.removeAttribute("readonly");
      return true;
    });
    expect(refused).toBe(true);
    await page.locator('input[name="name"]').fill("Hacked Inc.");
    await page.locator('input[name="name"]').evaluate((input) => {
      (input as HTMLInputElement).form?.requestSubmit();
    });
    await expect(
      page.getByText("Support mode: view only. This change was not made."),
    ).toBeVisible();
    const edits = (await mockCalls(request)).filter(
      (call) => call.method === "PUT" && call.path === "/organization/edit",
    );
    expect(edits.map((call) => call.status)).toEqual([403]);
    await open(page, "/org/settings");
    await expect(page.locator('input[name="name"]')).toHaveValue("Acme Inc.");
  });

  test("a visit in write mode can act, except hand the company over and close it", async ({
    page,
    request,
  }) => {
    await supportControl(request, { access: "write" });
    await signIn(page, ACCOUNTS.platform);
    await enterAsSupport(page, "org-1");
    await expect(banner(page)).toHaveAttribute("data-mode", "write");
    await expect(banner(page)).toContainText("view and act");

    await open(page, "/org/settings");
    await page.locator('input[name="name"]').fill("Acme Support Edit");
    await page.getByRole("button", { name: "Save", exact: true }).click();
    await expect(page.getByText("Saved.")).toBeVisible();
    await open(page, "/org/invitations");
    await expect(page.getByRole("button", { name: "Send invitation" })).toBeEnabled();

    // Closing is not allowed: the page says why
    await open(page, "/org/settings");
    await expect(
      page
        .getByText("Support mode: handing the company over and closing it are not allowed")
        .first(),
    ).toBeVisible();
    await expect(page.getByRole("button", { name: /^Schedule closing|^Close now/ })).toBeDisabled();
    await banner(page).getByRole("button", { name: "Leave support" }).click();
    await expect(page).toHaveURL(/\/platform\/organizations$/);
  });

  test("when the visit runs out the next request goes back to sign-in with a notice", async ({
    page,
    request,
  }) => {
    await signIn(page, ACCOUNTS.platform);
    await enterAsSupport(page, "org-1");
    await supportControl(request, { advance_minutes: 61 });
    await page.goto("/org/members");
    await expect(page).toHaveURL(/\/sign-in/);
    await expect(page.getByText("Your support visit ended")).toBeVisible();
    // The sign-in remembers where the person was going: the console of the companies
    await submitSignIn(page, ACCOUNTS.platform);
    await expect(page).toHaveURL(/\/platform\/organizations$/);
  });

  test("the owner sees who entered, why and in which mode, and the project may turn support off", async ({
    page,
    browser,
    request,
  }) => {
    await signIn(page, ACCOUNTS.platform);
    await enterAsSupport(page, "org-1", "Ticket 4821: the invoices do not load");
    await banner(page).getByRole("button", { name: "Leave support" }).click();
    await expect(page).toHaveURL(/\/platform\/organizations$/);

    const owner = await otherPerson(browser, ACCOUNTS.owner);
    await open(owner.page, "/org/settings");
    const visits = owner.page.getByTestId("visits-section");
    await expect(visits).toContainText("Sue Super");
    await expect(visits).toContainText("Ticket 4821: the invoices do not load");
    await expect(visits.getByTestId("support-visit")).toContainText("View only");

    // With support off nothing of it shows: no button, no banner, no section
    await supportControl(request, { access: "off" });
    await open(owner.page, "/org/settings");
    await expect(owner.page.getByRole("heading", { name: "Danger zone" })).toBeVisible();
    await expect(owner.page.getByTestId("visits-section")).toHaveCount(0);
    await open(page, "/platform/organizations/org-1");
    await expect(page.getByRole("button", { name: "Rename" })).toBeVisible();
    await expect(page.getByRole("button", { name: "Enter as support" })).toHaveCount(0);
    await owner.context.close();
  });

  test("a company with no visits explains what the section is for", async ({ page }) => {
    await signIn(page, ACCOUNTS.owner);
    await open(page, "/org/settings");
    const visits = page.getByTestId("visits-section");
    await expect(visits).toContainText("No visits yet");
    await expect(visits).toContainText("Nobody from the platform has entered this company.");
  });
});

test.describe("the console on a phone", () => {
  test("the list, the detail and the banner fit in 390 pixels", async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 800 });
    await signIn(page, ACCOUNTS.platform);
    await open(page, "/platform/organizations");
    await expect(visible(page, "link", "Acme Inc.")).toBeVisible();
    expect(await overflow(page)).toBeLessThanOrEqual(0);
    await open(page, "/platform/organizations/org-1");
    await expect(page.getByRole("button", { name: "Enter as support" })).toBeVisible();
    expect(await overflow(page)).toBeLessThanOrEqual(0);
    await enterAsSupport(page, "org-1", "Ticket 4821: the invoices do not load for the whole team");
    expect(await overflow(page)).toBeLessThanOrEqual(0);
    await open(page, "/org/settings");
    expect(await overflow(page)).toBeLessThanOrEqual(0);
  });
});

test.describe("accessibility of the console", () => {
  for (const theme of THEMES) {
    test(`the list, the detail and the banner pass axe in ${theme}`, async ({ page }) => {
      await useTheme(page, theme);
      await signIn(page, ACCOUNTS.platform);
      await open(page, "/platform/organizations");
      await expectNoViolations(page, `console list ${theme}`);
      await open(page, "/platform/organizations/org-1");
      await expectNoViolations(page, `console detail ${theme}`);
      await enterAsSupport(page, "org-1");
      await expectNoViolations(page, `support banner ${theme}`);
    });
  }
});
