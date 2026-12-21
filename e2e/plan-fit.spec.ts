import { expect, test, type APIRequestContext, type Page } from "@playwright/test";
import { expectNoViolations } from "./axe";
import { E2E } from "./env";
import {
  THEMES,
  USERS,
  configureMock,
  open,
  refreshPrices,
  resetMock,
  signIn,
  useTheme,
  visible,
} from "./helpers";

/**
 * Phase 2g.2 against the mock: a smaller plan only when it fits (backend 2.1p), back to the default plan with what will
 * be paused, the members and the client spaces a smaller plan paused, nobody entering a paused space, and the notices.
 */

const MEMBER = "mia.member@example.com";

const control = (request: APIRequestContext, path: string, data: Record<string, unknown>) =>
  request.post(`${E2E.mockUrl}${path}`, { data });
const agencyOn = (request: APIRequestContext, more: Record<string, unknown> = {}) =>
  control(request, "/__tenancy", { sub_accounts: true, ...more });

const card = (page: Page, plan: string) =>
  page.locator(`[data-testid="choose-card"][data-plan="${plan}"]`);
const row = (page: Page, name: string) =>
  page.getByRole("row", { name: new RegExp(name) }).and(page.locator(":visible"));
const rowMenu = async (page: Page, name: string, action: string) => {
  await row(page, name)
    .getByRole("button", { name: /actions/i })
    .click();
  await page.getByRole("menuitem", { name: action, exact: true }).click();
};
const switcher = (page: Page, company: string) => visible(page, "button", `Company: ${company}`);
const overflow = (page: Page) =>
  page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);

/** The id of a client space, read from its link in the list of clients. */
async function clientId(page: Page, name: string): Promise<string> {
  await open(page, "/org/clients");
  const href = await page.getByRole("link", { name }).first().getAttribute("href");
  const id = href?.split("/").pop() ?? "";
  expect(id).toMatch(/^ws-/);
  return id;
}

test.beforeEach(async ({ page, request }) => {
  await resetMock(request);
  await page.setViewportSize({ width: 1366, height: 900 });
  await refreshPrices(page);
});

test.describe("a smaller plan only when it fits", () => {
  test("a plan that does not fit is blocked with what to fix, and once it fits the change goes through", async ({
    page,
    request,
  }) => {
    // Acme is on Agency with 7 people and 2 pending invitations: Pro allows 8
    await control(request, "/__billing", { sub: "agencyActive", owner: "org-1" });
    await control(request, "/__people", { id: "org-1", count: 3 });
    await signIn(page, USERS.owner);
    await open(page, "/billing/plans");
    const pro = card(page, "pro");
    await expect(pro.getByTestId("move-blocked")).toBeDisabled();
    const notice = pro.getByTestId("plan-over");
    await expect(notice).toContainText("Pro does not fit what you have now");
    await expect(notice).toContainText(
      "You have 9 people (counting 2 pending invitations) and Pro allows 8. Remove 1 or choose another plan.",
    );
    await expect(notice.getByRole("link", { name: "Go to Members" })).toHaveAttribute(
      "href",
      "/org/members",
    );
    await expect(notice.getByRole("link", { name: "Go to Invitations" })).toHaveAttribute(
      "href",
      "/org/invitations",
    );

    // The owner removes one person from Members, and Pro fits
    await notice.getByRole("link", { name: "Go to Members" }).click();
    await expect(page).toHaveURL(/\/org\/members/);
    await rowMenu(page, "Person 03", "Remove from company");
    await page.getByRole("button", { name: "Remove", exact: true }).click();
    await expect(row(page, "Person 03")).toHaveCount(0);

    await open(page, "/billing/plans");
    await expect(card(page, "pro").getByTestId("plan-over")).toHaveCount(0);
    await card(page, "pro").getByRole("button", { name: "Change to Pro" }).click();
    const dialog = page.getByRole("dialog");
    await expect(dialog.getByTestId("change-quote")).toBeVisible();
    await dialog.getByRole("button", { name: "Confirm change" }).click();
    await expect(page.getByText(/^The change is set for/)).toBeVisible();
  });

  test("when someone joins while the change is open, the refusal says what is over", async ({
    page,
    request,
  }) => {
    await control(request, "/__billing", { sub: "agencyActive", owner: "org-1" });
    await signIn(page, USERS.owner);
    await open(page, "/billing/plans");
    await card(page, "pro").getByRole("button", { name: "Change to Pro" }).click();
    const dialog = page.getByRole("dialog");
    // The quote has to be in before they join: asked later, it would already say what is over
    await expect(dialog.getByTestId("change-quote")).toHaveAttribute("data-state", "ready");
    // Three more people join before the owner confirms: the backend refuses with 409 plan_over_limit
    await control(request, "/__people", { id: "org-1", count: 3 });
    await dialog.getByRole("button", { name: "Confirm change" }).click();
    const notice = dialog.getByTestId("plan-over");
    await expect(notice).toBeVisible();
    await expect(notice).toHaveAttribute("role", "alert");
    await expect(notice).toContainText("Pro allows 8. Remove 1 or choose another plan.");
    await expect(dialog.getByRole("button", { name: "Confirm change" })).toHaveCount(0);
  });
});

test.describe("back to the default plan", () => {
  test("the card of Free says what will be paused, links to choose first, and never blocks", async ({
    page,
  }) => {
    // Acme is on Pro with 4 people and 2 pending invitations; Free allows 2
    await signIn(page, USERS.owner);
    await open(page, "/billing/plans");
    const free = card(page, "free");
    await free.getByTestId("back-to-default").click();
    const dialog = page.getByRole("dialog");
    await expect(dialog).toContainText("Back to Free?");
    await expect(dialog).toContainText("You keep Pro until");
    const preview = dialog.getByTestId("pause-preview");
    await expect(preview).toHaveAttribute("data-pauses", "some");
    await expect(preview).toContainText("2 people will be paused.");
    await expect(preview).toContainText("Nothing is deleted");
    await expect(preview).toContainText("2 pending invitations are canceled.");
    await expect(preview.getByRole("link", { name: "Choose who stays active" })).toHaveAttribute(
      "href",
      "/org/members",
    );
    // Going back is never blocked
    await dialog.getByRole("button", { name: "Back to Free" }).click();
    await expect(page.getByText(/^Done\. Your account moves to Free on/).first()).toBeVisible();
    await expect(card(page, "free").getByTestId("returning")).toContainText(
      "Your account goes back to Free on",
    );

    // The subscription page says the same in its cancel dialog
    await open(page, "/billing");
    await expect(page.getByRole("button", { name: "Resume subscription" })).toBeVisible();
  });

  test("the cancel dialog of the subscription shows what will be paused", async ({ page }) => {
    await signIn(page, USERS.owner);
    await open(page, "/billing");
    await page.getByRole("button", { name: "Cancel subscription" }).click();
    const dialog = page.getByRole("dialog");
    await expect(dialog.getByTestId("pause-preview")).toContainText("2 people will be paused.");
  });
});

test.describe("members a smaller plan paused", () => {
  test("say why, and coming back takes a free seat", async ({ page, request }) => {
    await control(request, "/__plan_fit", { suspend: MEMBER, id: "org-1" });
    await signIn(page, USERS.owner);
    await open(page, "/org/members");
    const mia = row(page, "Mia Member");
    await expect(mia.getByTestId("paused-by-plan")).toContainText("Paused by the plan");

    // Without a free seat the backend refuses (402): the plan sheet of the app offers to change the plan, and the
    // window keeps the reason
    await control(request, "/__seats", { id: "org-1", limit: 5 });
    await rowMenu(page, "Mia Member", "Reactivate");
    const dialog = page.getByRole("dialog", { name: "Reactivate Mia Member in Acme Inc.?" });
    await expect(dialog).toContainText("They were paused when the plan got smaller");
    await dialog.getByRole("button", { name: "Reactivate" }).click();
    await expect(page.getByTestId("need-sheet-upgrade")).toBeVisible();
    await expect(page.getByTestId("need-action")).toHaveAttribute("href", "/billing/plans");
    await page.getByTestId("need-close").click();
    await expect(dialog).toContainText("Your plan has no free seats (5 of 5 in use).");

    // With room, the member is active again
    await control(request, "/__seats", { id: "org-1", limit: null });
    await dialog.getByRole("button", { name: "Reactivate" }).click();
    await expect(page.getByText("Mia Member can enter Acme Inc. again.").first()).toBeVisible();
    await expect(row(page, "Mia Member").getByTestId("paused-by-plan")).toHaveCount(0);
  });
});

test.describe("client spaces of an agency", () => {
  test("are paused with a confirmation, and resuming needs room in the plan", async ({
    page,
    request,
  }) => {
    await agencyOn(request, { client_limit: 2 });
    await signIn(page, USERS.owner);
    await open(page, "/org/clients");
    await rowMenu(page, "Bella Bakery", "Pause");
    const confirm = page.getByRole("dialog");
    await expect(confirm).toContainText("Pause Bella Bakery?");
    await expect(confirm).toContainText("Nothing is deleted.");
    await confirm.getByRole("button", { name: "Pause" }).click();
    await expect(page.getByText("Bella Bakery is paused.").first()).toBeVisible();
    await expect(row(page, "Bella Bakery").getByTestId("client-paused")).toContainText("Paused");
    await expect(page.getByTestId("clients-overview")).toContainText("Paused");

    // A paused space does not count: one more client fits the plan of two
    await page.getByTestId("new-client").click();
    await page.getByLabel("Client name", { exact: true }).fill("Dot Dairy");
    await page.getByRole("button", { name: "Create client" }).click();
    await expect(page.getByRole("link", { name: "Dot Dairy" }).first()).toBeVisible();

    // Now the plan is full: resuming is refused (402) and the plan sheet of the app offers to change the plan, as when
    // a client is created; no second window or note on top of it
    await open(page, "/org/clients");
    await rowMenu(page, "Bella Bakery", "Resume");
    await expect(page.getByTestId("need-sheet-upgrade")).toBeVisible();
    await expect(page.getByTestId("need-action")).toHaveAttribute("href", "/billing/plans");
    await expect(page.getByText(/client spaces and you have/)).toHaveCount(0);
    await page.getByTestId("need-close").click();
    await expect(page.getByTestId("need-sheet-upgrade")).toHaveCount(0);

    // Pausing another one makes room
    await rowMenu(page, "Casa Cafe", "Pause");
    await page.getByRole("dialog").getByRole("button", { name: "Pause" }).click();
    await expect(page.getByText("Casa Cafe is paused.").first()).toBeVisible();
    await rowMenu(page, "Bella Bakery", "Resume");
    await expect(page.getByText("Bella Bakery works again.").first()).toBeVisible();
    await expect(row(page, "Bella Bakery").getByTestId("client-paused")).toHaveCount(0);
  });

  test("a paused space can be closed from its page by the agency", async ({ page, request }) => {
    await agencyOn(request);
    await control(request, "/__plan_fit", { pause: "Casa Cafe" });
    await signIn(page, USERS.owner);
    await open(page, "/org/clients");
    await page.getByRole("link", { name: "Casa Cafe" }).first().click();
    await expect(
      page.getByText(/paused because the plan of your agency got smaller/),
    ).toBeVisible();
    await expect(page.getByRole("button", { name: "Enter this client" })).toHaveCount(0);
    const closing = page.getByTestId("close-client-card");
    await closing.getByRole("button", { name: /^Close/ }).click();
    const dialog = page.getByRole("dialog");
    await dialog.getByLabel(/^Type .* to confirm$/).fill("Casa Cafe");
    await dialog.getByRole("button", { name: "Close the space" }).click();
    await expect(page).toHaveURL(/\/org\/clients$/);
  });
});

test.describe("nobody enters a paused space", () => {
  test("its kind shows, a switch into it is refused with a notice, and a session inside ends with a notice", async ({
    page,
    request,
    browser,
  }) => {
    // The token is renewed on the next page: that is when the backend says why the session ended
    await configureMock(request, { accessTtl: 30 });
    await agencyOn(request);
    await signIn(page, USERS.owner);
    const bella = await clientId(page, "Bella Bakery");
    // Mia, of the agency, is also one of the people of Bella Bakery
    await control(request, "/__member", { email: MEMBER, id: bella, role: "member" });

    const other = await browser.newContext({ baseURL: E2E.webOrigin });
    const mia = await other.newPage();
    await mia.setViewportSize({ width: 1366, height: 900 });
    await signIn(mia, MEMBER);
    // The kind of each company: Acme is an agency and Bella a client of it, in the switcher and in My account
    await switcher(mia, "Acme Inc.").click();
    const item = mia.getByRole("menuitemradio", { name: /Bella Bakery/ });
    await expect(item.getByTestId("kind-badge")).toHaveText("Client of Acme Inc.");
    await expect(
      mia.getByRole("menuitemradio", { name: /^Acme Inc\./ }).getByTestId("kind-badge"),
    ).toHaveText("Agency");
    await mia.keyboard.press("Escape");
    await open(mia, "/account/companies");
    const listed = mia.getByTestId("my-company").filter({ hasText: "Bella Bakery" });
    await expect(listed.getByTestId("kind-badge")).toHaveText("Client of Acme Inc.");

    // The agency pauses Bella while the page of Mia still offers it: entering it is refused with a clear notice
    await open(page, "/org/clients");
    await rowMenu(page, "Bella Bakery", "Pause");
    await page.getByRole("dialog").getByRole("button", { name: "Pause" }).click();
    await expect(page.getByText("Bella Bakery is paused.").first()).toBeVisible();
    await listed.getByRole("button", { name: "Enter Bella Bakery" }).click();
    await expect(mia).toHaveURL(/\/account\/companies\?paused=1/);
    await expect(mia.getByTestId("paused-notice")).toContainText("That client space is paused");
    const greyed = mia.getByTestId("my-company").filter({ hasText: "Bella Bakery" });
    await expect(greyed).toHaveAttribute("data-paused", "true");
    await expect(greyed.getByTestId("company-paused")).toContainText("Paused");
    await expect(greyed.getByRole("button", { name: "Enter Bella Bakery" })).toHaveCount(0);
    await switcher(mia, "Acme Inc.").click();
    const paused = mia.getByRole("menuitemradio", { name: /Bella Bakery/ });
    await expect(paused).toHaveAttribute("aria-disabled", "true");
    await expect(paused.getByTestId("paused-note")).toBeVisible();
    // Grey by its color, never faded: the line that says why has to be readable
    await expect(paused).toHaveCSS("opacity", "1");
    await mia.keyboard.press("Escape");

    // Resumed, Mia enters; paused again, her session there ends and the sign-in page says why
    await rowMenu(page, "Bella Bakery", "Resume");
    await expect(page.getByText("Bella Bakery works again.").first()).toBeVisible();
    await open(mia, "/account/companies");
    await mia.getByRole("button", { name: "Enter Bella Bakery" }).click();
    await expect(switcher(mia, "Bella Bakery")).toBeVisible();
    await rowMenu(page, "Bella Bakery", "Pause");
    await page.getByRole("dialog").getByRole("button", { name: "Pause" }).click();
    await expect(page.getByText("Bella Bakery is paused.").first()).toBeVisible();
    await mia.goto("/org/members");
    await expect(mia).toHaveURL(/\/sign-in\?support=paused/);
    await expect(
      mia.getByText("The client space you were in was paused by its agency"),
    ).toBeVisible();
    await other.close();
  });
});

test.describe("the notices of a smaller plan", () => {
  test("show in the inbox and open the right page", async ({ page, request }) => {
    await control(request, "/__bell", {});
    await signIn(page, USERS.owner);
    await open(page, "/account/notifications");
    const paused = page.getByRole("link", { name: /What did not fit the Free plan/ });
    await expect(paused).toHaveAttribute("href", "/billing/plans");
    await expect(
      page.getByRole("link", { name: /Your access to Acme Inc\. is on pause/ }),
    ).toHaveAttribute("href", "/account/companies");
    await paused.click();
    await expect(page).toHaveURL(/\/billing\/plans$/);
  });
});

test.describe("Platform > Companies", () => {
  test("shows the owner, the kind and the state, filters by kind, finds an owner's email and lists the members", async ({
    page,
    request,
  }) => {
    await agencyOn(request);
    await control(request, "/__plan_fit", { pause: "Casa Cafe" });
    await control(request, "/__plan_fit", { suspend: MEMBER, id: "org-1" });
    await control(request, "/__member", {
      email: "omar.owner@example.com",
      id: "org-1",
      role: "owner",
    });
    await signIn(page, "sue.super@example.com");
    await open(page, "/platform/organizations");
    // Anchored: the rows of its clients say "Client of Acme Inc." too
    const acme = row(page, "^Acme Inc\\.");
    await expect(acme.getByTestId("company-owner")).toContainText("Olga Owner");
    await expect(acme.getByTestId("company-owner")).toContainText("olga.owner@example.com");
    await expect(acme.getByTestId("company-owner")).toContainText("+1");
    await expect(acme.getByTestId("kind-badge")).toHaveText("Agency");
    await expect(row(page, "Globex")).toContainText("Standard");
    const casa = row(page, "Casa Cafe");
    await expect(casa.getByTestId("kind-badge")).toHaveText("Client of Acme Inc.");
    await expect(casa.getByTestId("company-paused")).toHaveText("Paused");
    // A client space its agency still owns has no owner of its own
    await expect(casa).toContainText("No owner");

    // The filter by kind
    await page.getByRole("combobox", { name: "Kind" }).click();
    await page.getByRole("option", { name: "Client" }).click();
    await expect(page).toHaveURL(/kind=client/);
    await expect(row(page, "Bella Bakery")).toBeVisible();
    await expect(page.getByRole("cell", { name: "Globex", exact: true })).toHaveCount(0);

    // The search also finds the email of an owner
    await open(page, "/platform/organizations");
    await expect(page.getByRole("searchbox")).toHaveAttribute(
      "placeholder",
      "Search by company name or owner email",
    );
    await page.getByRole("searchbox").fill("carl.closer");
    await expect(page.getByRole("cell", { name: "Hooli", exact: true })).toBeVisible();
    await expect(page.getByRole("cell", { name: "Globex", exact: true })).toHaveCount(0);

    // The members of a company, read only
    await open(page, "/platform/organizations/org-1");
    const members = page.getByTestId("console-members");
    await expect(members.getByRole("heading", { name: "Members" })).toBeVisible();
    await expect(row(page, "Olga Owner")).toContainText("olga.owner@example.com");
    await expect(row(page, "Mia Member").getByTestId("console-member-paused")).toHaveText(
      "Paused by the plan",
    );
    await expect(members.getByRole("button", { name: /actions/i })).toHaveCount(0);
  });
});

test.describe("the new screens hold up", () => {
  test("on a phone with no horizontal scroll", async ({ page, request }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await agencyOn(request);
    await control(request, "/__plan_fit", { pause: "Bella Bakery" });
    await control(request, "/__plan_fit", { suspend: MEMBER, id: "org-1" });
    await control(request, "/__people", { id: "org-1", count: 3 });
    await control(request, "/__billing", { sub: "agencyActive", owner: "org-1" });
    await signIn(page, USERS.owner);
    for (const path of ["/billing/plans", "/org/members", "/org/clients", "/account/companies"]) {
      await open(page, path);
      await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
      expect(await overflow(page), path).toBeLessThanOrEqual(0);
    }
    await open(page, "/billing/plans");
    await expect(card(page, "pro").getByTestId("plan-over")).toBeVisible();
    expect(await overflow(page)).toBeLessThanOrEqual(0);
    await card(page, "free").getByTestId("back-to-default").click();
    await expect(page.getByRole("dialog").getByTestId("pause-preview")).toBeVisible();
    expect(await overflow(page)).toBeLessThanOrEqual(0);
  });

  test("the console of the companies on a phone, with its kind filter and members", async ({
    page,
    request,
  }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await agencyOn(request);
    await control(request, "/__plan_fit", { pause: "Casa Cafe" });
    await control(request, "/__plan_fit", { suspend: MEMBER, id: "org-1" });
    await signIn(page, "sue.super@example.com");
    await open(page, "/platform/organizations?kind=agency");
    const list = page.getByRole("list", { name: /compan/i }).and(page.locator(":visible"));
    await expect(list.getByText("Acme Inc.", { exact: true })).toBeVisible();
    await expect(list.getByText("Globex", { exact: true })).toHaveCount(0);
    expect(await overflow(page)).toBeLessThanOrEqual(0);
    await open(page, "/platform/organizations/org-1");
    const members = page.getByTestId("console-members");
    await expect(
      members.getByTestId("console-member-paused").and(page.locator(":visible")),
    ).toHaveText("Paused by the plan");
    expect(await overflow(page)).toBeLessThanOrEqual(0);
  });

  for (const theme of THEMES) {
    test(`have no accessibility violations in ${theme}`, async ({ page, request }) => {
      await useTheme(page, theme);
      await agencyOn(request);
      await control(request, "/__plan_fit", { pause: "Bella Bakery" });
      await control(request, "/__plan_fit", { suspend: MEMBER, id: "org-1" });
      await control(request, "/__people", { id: "org-1", count: 3 });
      await control(request, "/__billing", { sub: "agencyActive", owner: "org-1" });
      await signIn(page, USERS.owner);
      for (const path of ["/billing/plans", "/org/members", "/org/clients", "/account/companies"]) {
        await open(page, path);
        await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
        await expectNoViolations(page, `${path} (${theme})`);
      }
      await open(page, "/billing/plans");
      await card(page, "free").getByTestId("back-to-default").click();
      await expect(page.getByRole("dialog").getByTestId("pause-preview")).toBeVisible();
      await expectNoViolations(page, `back to Free (${theme})`, true);

      // The console of the companies, as the platform
      await page.context().clearCookies();
      await useTheme(page, theme);
      await signIn(page, "sue.super@example.com");
      for (const path of ["/platform/organizations", "/platform/organizations/org-1"]) {
        await open(page, path);
        await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
        await expectNoViolations(page, `${path} (${theme})`);
      }
    });
  }
});
