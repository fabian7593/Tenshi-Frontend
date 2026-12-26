import { expect, test, type Page } from "@playwright/test";
import { E2E } from "./env";
import { expectNoViolations } from "./axe";
import { THEMES, USERS, alerts, mockCalls, open, resetMock, signIn, useTheme } from "./helpers";

const ACCOUNTS = {
  owner: USERS.owner,
  manager: "mara.manager@example.com",
  member: "mia.member@example.com",
  support: "sol.support@example.com",
  alone: "omar.owner@example.com",
  newcomer: "nora.nocompany@example.com",
} as const;

test.beforeEach(async ({ request }) => {
  await resetMock(request);
});

const row = (page: Page, name: string) =>
  page.getByRole("row", { name: new RegExp(name) }).and(page.locator(":visible"));

const rowMenu = async (page: Page, name: string, action: string) => {
  await row(page, name)
    .getByRole("button", { name: /actions/i })
    .click();
  await page.getByRole("menuitem", { name: action }).click();
};

const capSeats = (request: Parameters<typeof resetMock>[0], limit: number | null) =>
  request.post(`${E2E.mockUrl}/__seats`, { data: { id: "org-1", limit } });

test.describe("members", () => {
  test("the owner sees the members, the seats meter and the three tabs", async ({ page }) => {
    await signIn(page, ACCOUNTS.owner);
    await open(page, "/org");
    await expect(page).toHaveURL(/\/org\/members$/);
    await expect(page.getByRole("heading", { name: "Acme Inc." })).toBeVisible();
    const tabs = page.getByRole("navigation", { name: "Company sections" });
    for (const name of ["Members", "Invitations", "Settings"]) {
      await expect(tabs.getByRole("link", { name })).toBeVisible();
    }
    await expect(page.getByTestId("seats")).toContainText("6 of 8 seats");
    await expect(row(page, "Mia Member")).toBeVisible();
    await expect(row(page, "Olga Owner")).toContainText("You");
    // The menu has one entry for the company, lit on every tab: the tabs live inside the page
    const menu = page.getByRole("navigation", { name: "Main menu" }).and(page.locator(":visible"));
    const company = menu.getByRole("link", { name: "Company" });
    await expect(company).toHaveAttribute("aria-current", "page");
    await expect(menu.getByRole("link", { name: "Members" })).toHaveCount(0);
    await tabs.getByRole("link", { name: "Settings" }).click();
    await expect(page).toHaveURL(/\/org\/settings$/);
    await expect(company).toHaveAttribute("aria-current", "page");
  });

  test("the list is searched, and only roles below the owner are offered", async ({ page }) => {
    await signIn(page, ACCOUNTS.owner);
    await open(page, "/org/members");
    await page.getByLabel("Search members").fill("sol");
    await expect(row(page, "Sol Support")).toBeVisible();
    await expect(row(page, "Mia Member")).toHaveCount(0);
    await rowMenu(page, "Sol Support", "Change role");
    await page.getByRole("combobox", { name: "Role" }).click();
    // The company has an administrator-less ladder: owner and billing are not assignable
    await expect(page.getByRole("option", { name: "Manager" })).toBeVisible();
    await expect(page.getByRole("option", { name: "Owner" })).toHaveCount(0);
    await expect(page.getByRole("option", { name: "Billing" })).toHaveCount(0);
  });

  test("a role is changed and the backend gets the code", async ({ page, request }) => {
    await signIn(page, ACCOUNTS.owner);
    await open(page, "/org/members");
    await rowMenu(page, "Mia Member", "Change role");
    await page.getByRole("combobox", { name: "Role" }).click();
    await page.getByRole("option", { name: "Support" }).click();
    await page.getByRole("button", { name: "Save role" }).click();
    await expect(row(page, "Mia Member")).toContainText("Support");
    const calls = await mockCalls(request);
    expect(
      calls.some((call) => call.method === "PUT" && call.path === "/organization_member/edit"),
    ).toBe(true);
  });

  test("a member is removed after a confirmation, and the owner cannot be", async ({ page }) => {
    await signIn(page, ACCOUNTS.owner);
    await open(page, "/org/members");
    await rowMenu(page, "Sol Support", "Remove from company");
    await expect(page.getByRole("dialog")).toContainText("Remove Sol Support from Acme Inc.?");
    await page.getByRole("button", { name: "Remove", exact: true }).click();
    await expect(row(page, "Sol Support")).toHaveCount(0);
    // Nobody removes themselves: their own row has no menu
    await expect(row(page, "Olga Owner").getByRole("button", { name: /actions/i })).toHaveCount(0);
  });

  test("the company is handed over with the typed name and the role afterwards", async ({
    page,
    request,
  }) => {
    await signIn(page, ACCOUNTS.owner);
    await open(page, "/org/members");
    await rowMenu(page, "Mara Manager", "Hand over the company");
    const dialog = page.getByRole("dialog");
    await expect(dialog).toContainText("Hand Acme Inc. over to Mara Manager");
    // Their card does not stay behind, and the new owner is the one who pays from now on
    await expect(dialog).toContainText("it is taken out and never charged again");
    await expect(dialog).toContainText("from then on Mara Manager pays it");
    const confirm = dialog.getByRole("button", { name: "Hand over" });
    await expect(confirm).toBeDisabled();
    await dialog.getByRole("combobox", { name: "Your role afterwards" }).click();
    await page.getByRole("option", { name: "Support" }).click();
    await dialog.getByRole("textbox").fill("Acme Inc.");
    await confirm.click();
    // The session of the old owner ends in that company: sign in again, with a notice
    await expect(page).toHaveURL(/\/sign-in\?transferred=1/);
    await expect(page.getByText(/handed over|sign in again/i).first()).toBeVisible();
    const calls = await mockCalls(request);
    const call = calls.find((item) => item.path.endsWith("/transfer_ownership"));
    expect(call?.status).toBe(200);
  });

  test("a manager cannot hand the company over nor touch a higher role", async ({ page }) => {
    await signIn(page, ACCOUNTS.manager);
    await open(page, "/org/members");
    await expect(row(page, "Mia Member")).toBeVisible();
    await rowMenu(page, "Mia Member", "Change role");
    await page.keyboard.press("Escape");
    await row(page, "Mia Member")
      .getByRole("button", { name: /actions/i })
      .click();
    await expect(page.getByRole("menuitem", { name: "Hand over the company" })).toHaveCount(0);
  });

  test("a member without the permission has no members tab and cannot open it", async ({
    page,
  }) => {
    await signIn(page, ACCOUNTS.member);
    await open(page, "/org/members");
    await expect(page.getByRole("link", { name: "Invitations" })).toHaveCount(0);
    await expect(row(page, "Mia Member")).toHaveCount(0);
  });

  test("the only person of a company sees how to invite the team", async ({ page }) => {
    await signIn(page, ACCOUNTS.alone);
    await open(page, "/org/members");
    await expect(page.getByTestId("alone")).toContainText("Only you are here");
  });
});

const addPeople = (request: Parameters<typeof resetMock>[0], count: number, deleted = false) =>
  request.post(`${E2E.mockUrl}/__people`, { data: { id: "org-1", count, deleted } });

/** The names of the rows on screen, in order (the visible table only, not the cards of a phone). */
const names = async (page: Page): Promise<string[]> => {
  const cells = page.locator("table:visible tbody tr td:first-child");
  return (await cells.allInnerTexts()).map((text) => text.split(/\r?\n/)[0]?.trim() ?? "");
};

test.describe("members on the server", () => {
  test("the search looks in name, last name and email, and the server does it", async ({
    page,
    request,
  }) => {
    await signIn(page, ACCOUNTS.owner);
    await open(page, "/org/members");
    const search = page.getByLabel("Search members");
    await search.fill("support");
    await expect(row(page, "Sol Support")).toBeVisible();
    await expect(row(page, "Mia Member")).toHaveCount(0);
    await search.fill("mia.member@");
    await expect(row(page, "Mia Member")).toBeVisible();
    await expect(row(page, "Sol Support")).toHaveCount(0);
    await expect(page).toHaveURL(/q=mia\.member/);
    const calls = await mockCalls(request);
    expect(
      calls.filter((call) => call.path === "/organization_member/get_all").length,
    ).toBeGreaterThan(1);
  });

  test("it is ordered by name and by email, both ways", async ({ page }) => {
    await signIn(page, ACCOUNTS.owner);
    await open(page, "/org/members");
    const asc = await names(page);
    expect(asc).toEqual([...asc].sort((a, b) => a.localeCompare(b)));
    await page.getByRole("button", { name: "Member", exact: true }).click();
    await expect(page).toHaveURL(/sort=name&order=desc/);
    expect(await names(page)).toEqual([...asc].reverse());
    await open(page, "/org/members?sort=email&order=asc");
    await expect(page.getByRole("columnheader", { name: /Email/ })).toHaveAttribute(
      "aria-sort",
      "ascending",
    );
    expect((await names(page))[0]).toBe("Mara Manager");
    // The role is not an order: the backend orders it by code, not by the name a person reads
    await expect(page.getByRole("columnheader", { name: "Role" }).getByRole("button")).toHaveCount(
      0,
    );
  });

  test("with 60 more people the pages come from the server, and the role filter narrows them", async ({
    page,
    request,
  }) => {
    await capSeats(request, null);
    await addPeople(request, 60);
    await signIn(page, ACCOUNTS.owner);
    await open(page, "/org/members");
    await expect(page.getByText("Showing 1 to 25 of 64").first()).toBeVisible();
    await page.getByRole("button", { name: "Next page" }).first().click();
    await expect(page).toHaveURL(/page=2/);
    await expect(page.getByText("Showing 26 to 50 of 64").first()).toBeVisible();
    expect(await names(page)).toHaveLength(25);
    await open(page, "/org/members?role_code=support");
    await expect(row(page, "Sol Support")).toBeVisible();
    await expect(page.getByText("Person 01")).toHaveCount(0);
    await open(page, "/org/members?q=person6");
    await expect(row(page, "Person 60")).toBeVisible();
    await expect(row(page, "Person 59")).toHaveCount(0);
    // The seats meter counts from the plan, not from the page on screen
    await expect(page.getByTestId("seats")).toContainText("in use");
  });

  test("an account that was deleted says so in words, never an id", async ({ page, request }) => {
    await addPeople(request, 0, true);
    await signIn(page, ACCOUNTS.owner);
    await open(page, "/org/members");
    const gone = row(page, "Deleted account");
    await expect(gone).toBeVisible();
    await expect(gone).not.toContainText("gone@example.com");
    await expect(gone).not.toContainText(/\d{5,}/);
    await rowMenu(page, "Deleted account", "Remove from company");
    await expect(page.getByRole("dialog")).toContainText("Remove Deleted account from Acme Inc.?");
  });

  test("the invitations say who invited", async ({ page }) => {
    await signIn(page, ACCOUNTS.owner);
    await open(page, "/org/invitations");
    await expect(
      page.getByRole("row", { name: /wes\.waiting/ }).and(page.locator(":visible")),
    ).toContainText("Olga Owner");
  });
});

test.describe("seats and invitations", () => {
  test("an invitation is sent, its link shown once, and the newcomer joins with the role", async ({
    page,
    request,
    browser,
  }) => {
    await signIn(page, ACCOUNTS.owner);
    await open(page, "/org/invitations");
    await page.getByLabel("Email", { exact: true }).fill(ACCOUNTS.newcomer);
    await page.getByRole("combobox", { name: "Role" }).click();
    await page.getByRole("option", { name: "Support" }).click();
    // By email is the default; choosing "Copy a link" changes the button
    await expect(page.getByRole("radio", { name: /By email/ })).toBeChecked();
    await page.getByRole("radio", { name: /Copy a link/ }).click();
    await page.getByRole("button", { name: "Create link" }).click();
    const delivery = page.getByTestId("delivery");
    await expect(delivery).toContainText(
      `The link for ${ACCOUNTS.newcomer} to join Acme Inc. is ready.`,
    );
    await expect(delivery).toContainText("shown only now");
    await expect(delivery.getByRole("button", { name: "Copy link" })).toBeVisible();
    await expect(
      page.getByRole("row", { name: new RegExp(ACCOUNTS.newcomer) }).first(),
    ).toContainText("Pending");
    const other = await browser.newContext();
    const second = await other.newPage();
    await signIn(second, ACCOUNTS.newcomer);
    await expect(second).toHaveURL(/\/welcome$/);
    await second.getByRole("button", { name: /Join Acme Inc\./ }).click();
    await expect(second).toHaveURL(/\/app$/);
    await other.close();
    await open(page, "/org/members");
    await expect(row(page, "nora")).toContainText("Support");
    expect((await mockCalls(request)).some((call) => call.path.includes("/invitation"))).toBe(true);
  });

  test("states are listed, a pending one is sent again and another is canceled", async ({
    page,
  }) => {
    await signIn(page, ACCOUNTS.owner);
    await open(page, "/org/invitations");
    const table = page.getByRole("table").and(page.locator(":visible"));
    for (const status of ["Pending", "Accepted", "Expired", "Canceled"]) {
      await expect(table.getByText(status, { exact: true }).first()).toBeVisible();
    }
    const pending = page.getByRole("row", { name: /wes\.waiting/ }).and(page.locator(":visible"));
    const act = async (name: string) => {
      await pending.getByRole("button", { name: /^Actions for/ }).click();
      await page.getByRole("menuitem", { name }).click();
    };
    // "Resend email" sends it; "New link" only makes the link, shown right there
    await act("Resend email");
    await expect(page.getByTestId("delivery")).toContainText(
      "Invitation to Acme Inc. sent to wes.waiting@example.com.",
    );
    await act("New link");
    await expect(page.getByTestId("delivery")).toContainText("is ready");
    await expect(
      page.getByTestId("delivery").getByRole("button", { name: "Copy link" }),
    ).toBeVisible();
    await act("Cancel invitation");
    await page.getByRole("dialog").getByRole("button", { name: "Cancel invitation" }).click();
    await expect(pending.getByText("Canceled", { exact: true })).toBeVisible();
  });

  test("a full plan turns Invite off and a late 402 shows the text of the web", async ({
    page,
    request,
  }) => {
    await signIn(page, ACCOUNTS.owner);
    await open(page, "/org/invitations");
    // The plan fills up after the page was drawn: the backend answers 402 and the web explains it
    await capSeats(request, 6);
    await page.getByLabel("Email", { exact: true }).fill("late.guest@example.com");
    await page.getByRole("button", { name: "Send invitation" }).click();
    await expect(alerts(page).first()).toContainText(/seat|plan/i);
    await open(page, "/org/members");
    await expect(page.getByTestId("seats")).toContainText("6 of 6 seats");
    await expect(page.getByTestId("seats")).toContainText("Your plan is full.");
    await expect(page.getByTestId("seats").getByRole("button", { name: "Invite" })).toBeDisabled();
    await capSeats(request, null);
    await open(page, "/org/members");
    await expect(page.getByTestId("seats")).toContainText("6 in use");
  });
});

test.describe("modes without companies", () => {
  test("the phone shows the list without a horizontal scroll", async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 800 });
    await signIn(page, ACCOUNTS.owner);
    await open(page, "/org/members");
    await expect(page.getByText("Mia Member").and(page.locator(":visible"))).toBeVisible();
    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
    );
    expect(overflow).toBeLessThanOrEqual(0);
  });

  test("a client without a company gets nothing of this area", async ({ page }) => {
    await signIn(page, USERS.client);
    for (const path of ["/org", "/org/members", "/org/invitations"]) {
      const response = await page.goto(path);
      expect(response?.status()).toBe(404);
    }
    await expect(page.getByRole("link", { name: "Members" })).toHaveCount(0);
  });
});

test.describe("accessibility of the company area", () => {
  for (const theme of THEMES) {
    test(`members, invitations and the windows pass axe, ${theme} theme`, async ({ page }) => {
      await useTheme(page, theme);
      await signIn(page, ACCOUNTS.owner);
      await open(page, "/org/members");
      await expectNoViolations(page, `members ${theme}`);
      await rowMenu(page, "Mia Member", "Change role");
      await expectNoViolations(page, `change role ${theme}`, true);
      await page.keyboard.press("Escape");
      await rowMenu(page, "Mara Manager", "Hand over the company");
      await expectNoViolations(page, `hand over ${theme}`, true);
      await page.keyboard.press("Escape");
      await open(page, "/org/invitations");
      await expectNoViolations(page, `invitations ${theme}`);
      await open(page, "/org/members?q=a&sort=email&order=desc");
      await expectNoViolations(page, `members searched and ordered ${theme}`);
    });
  }
});
