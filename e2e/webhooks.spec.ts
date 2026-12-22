import { expect, test, type APIRequestContext, type Page } from "@playwright/test";
import { expectNoViolations } from "./axe";
import { E2E } from "./env";
import { USERS, open, overflow, resetMock, signIn, visible } from "./helpers";

/**
 * Phase 4 (spec 130, d8-d12), the webhooks: the destinations of a company (`/org/webhooks`), of a person without
 * companies (`/account/webhooks`) and of the platform (`/platform/webhooks`). `/__webhooks` of the mock turns the module
 * on and may start with some destinations.
 */
const MEMBER = "mia.member@example.com";
const webhooksMock = (request: APIRequestContext, data: Record<string, unknown> = {}) =>
  request.post(`${E2E.mockUrl}/__webhooks`, { data: { on: true, ...data } });

const dialogOf = (page: Page) => page.getByRole("dialog");
const switcher = (page: Page, company: string) => visible(page, "button", `Company: ${company}`);

/** Adds a destination through the three steps and closes the window. */
async function addDestination(page: Page, url: string, name: string): Promise<void> {
  await page.getByTestId("webhook-add").first().click();
  const dialog = dialogOf(page);
  await dialog.getByTestId("webhook-url").fill(url);
  await dialog.getByTestId("webhook-name").fill(name);
  await dialog.getByTestId("webhook-next").click();
  await dialog.getByTestId("webhook-save").click();
  await expect(dialog.getByTestId("webhook-send-test")).toBeVisible();
  await dialog.getByTestId("webhook-done").click();
  await expect(dialog).toBeHidden();
}

test.beforeEach(async ({ request }) => {
  await resetMock(request);
});

test.describe("webhooks of a company (phase 4)", () => {
  test("empty, the page says what it is for, with three examples and one button", async ({
    page,
    request,
  }) => {
    await webhooksMock(request);
    await signIn(page, USERS.owner);
    await open(page, "/org/webhooks");
    await expect(page.getByText("Connect this app to your other tools")).toBeVisible();
    await expect(page.getByTestId("webhook-examples").getByRole("listitem")).toHaveCount(3);
    await expect(page.getByTestId("webhook-add")).toHaveCount(1);
    await expectNoViolations(page, "the empty webhooks page");
  });

  test("a destination is added in three steps: where, what and a test, with the secret once", async ({
    page,
    request,
  }) => {
    await webhooksMock(request, { answer: "succeeded" });
    await signIn(page, USERS.owner);
    await open(page, "/org/webhooks");
    await page.getByTestId("webhook-add").click();
    const dialog = dialogOf(page);
    // Where: the address is checked before going on, in words
    await dialog.getByTestId("webhook-next").click();
    await expect(dialog.getByText("Paste the address the other tool gives you.")).toBeVisible();
    await dialog.getByTestId("webhook-url").fill("hooks.zapier.com/abc");
    await dialog.getByTestId("webhook-next").click();
    await expect(
      dialog.getByText("That is not a web address. It starts with https://"),
    ).toBeVisible();
    await dialog.getByTestId("webhook-url").fill("https://hooks.zapier.com/hooks/catch/1/abc");
    await dialog.getByTestId("webhook-name").fill("Sales sheet");
    await expectNoViolations(page, "the first step of a destination", true);
    await dialog.getByTestId("webhook-next").click();
    // What: every event by default; the catalog says what each one is
    await expect(dialog.getByTestId("webhook-events-all")).toBeChecked();
    await dialog.getByTestId("webhook-events-all").uncheck();
    await expect(
      dialog.getByText("A plan, a renewal, credits or a one-time purchase was paid"),
    ).toBeVisible();
    await dialog.getByTestId("webhook-event-payment.succeeded").check();
    await dialog.getByTestId("webhook-event-organization.member_added").check();
    await dialog.getByTestId("webhook-save").click();
    // Test: the secret, shown this once, and a test with its result in words
    await expect(dialog.getByText("Copy it now: it is shown only this once.")).toBeVisible();
    await expect(dialog.getByRole("textbox", { name: "Secret" })).toHaveValue(/^whsec_/);
    await dialog.getByTestId("webhook-send-test").click();
    await expect(dialog.getByTestId("webhook-test-result")).toContainText("The test arrived");
    await dialog.getByTestId("webhook-done").click();
    const card = page.getByTestId("webhook-destination-1");
    await expect(card.getByRole("heading", { name: "Sales sheet" })).toBeVisible();
    await expect(card.getByTestId("webhook-state")).toHaveText("Working");
    await expect(card.getByText("2 events")).toBeVisible();
  });

  test("a test that does not arrive says why, in words", async ({ page, request }) => {
    await webhooksMock(request, {
      answer: "failed",
      destinations: [{ organization: "org-1", description: "My server" }],
    });
    await signIn(page, USERS.owner);
    await open(page, "/org/webhooks");
    await page.getByTestId("webhook-destination-1-more").click();
    await page.getByRole("menuitem", { name: "Send a test" }).click();
    const result = page.getByRole("dialog").getByTestId("webhook-test-result");
    await expect(result).toContainText("The test did not arrive");
    await expect(result).toContainText("The problem is there, not here.");
  });

  test("the states in words: failing since a date, paused by itself; deliveries can be sent again", async ({
    page,
    request,
  }) => {
    await webhooksMock(request, {
      destinations: [
        { organization: "org-1", description: "Slack", state: "failing" },
        { organization: "org-1", description: "Make", state: "paused_by_itself" },
      ],
    });
    await signIn(page, USERS.owner);
    await open(page, "/org/webhooks");
    const failing = page.getByTestId("webhook-destination-1");
    await expect(failing.getByTestId("webhook-state")).toContainText("Failing since");
    const paused = page.getByTestId("webhook-destination-2");
    await expect(paused.getByTestId("webhook-state")).toHaveText("Paused by itself");
    await expect(paused.getByText(/after 20 deliveries in a row did not arrive/)).toBeVisible();
    await expectNoViolations(page, "the destinations and their states");

    // The deliveries: when, which event, the result in words; the technical part folded
    await failing.getByTestId("webhook-destination-1-deliveries").click();
    const sheet = page.getByTestId("webhook-deliveries");
    const delivery = sheet.getByTestId("webhook-delivery-1");
    await expect(delivery.getByText("A payment was made")).toBeVisible();
    await expect(delivery.getByText("Did not arrive")).toBeVisible();
    await expect(delivery.getByText("Internal Server Error")).toBeHidden();
    await delivery.getByText("Technical details").click();
    await expect(delivery.getByText("Internal Server Error")).toBeVisible();
    await delivery.getByRole("button", { name: /^Send again/ }).click();
    await expect(page.getByText("Sent again").first()).toBeVisible();
    // The seeds took 1 and 2: the delivery sent again is the third one
    await expect(sheet.getByTestId("webhook-delivery-3")).toBeVisible();
    // Escape would close the notice of "Sent again" first (it is on top): the sheet closes with its button
    await page.getByRole("dialog").getByRole("button", { name: "Close" }).first().click();
    await expect(page.getByRole("dialog")).toHaveCount(0);

    // Resuming the one that paused by itself: its last delivery did not arrive, so it offers a test
    await paused.getByRole("button", { name: "Resume" }).click();
    await expect(paused.getByTestId("webhook-state")).toHaveText("The last one did not arrive");
    await expect(paused.getByText("The last thing we sent did not arrive.")).toBeVisible();
    await expect(paused.getByRole("button", { name: "Send a test" })).toBeVisible();
  });

  test("pause and resume with the switch; delete asks first", async ({ page, request }) => {
    await webhooksMock(request, {
      destinations: [{ organization: "org-1", description: "Zapier" }],
    });
    await signIn(page, USERS.owner);
    await open(page, "/org/webhooks");
    const card = page.getByTestId("webhook-destination-1");
    await card.getByRole("switch", { name: "Send to “Zapier”" }).click();
    await expect(card.getByTestId("webhook-state")).toHaveText("Paused");
    await card.getByRole("switch", { name: "Send to “Zapier”" }).click();
    await expect(card.getByTestId("webhook-state")).toHaveText("Working");

    await page.getByTestId("webhook-destination-1-more").click();
    await page.getByRole("menuitem", { name: "Change the secret" }).click();
    await dialogOf(page).getByRole("button", { name: "Change the secret" }).click();
    await expect(dialogOf(page).getByRole("textbox", { name: "Secret" })).toHaveValue(
      "whsec_mock_new_1",
    );
    await dialogOf(page).getByRole("button", { name: "Done" }).click();

    await page.getByTestId("webhook-destination-1-more").click();
    await page.getByRole("menuitem", { name: "Delete" }).click();
    await expect(dialogOf(page)).toContainText("This cannot be undone.");
    await dialogOf(page).getByRole("button", { name: "Delete" }).click();
    await expect(page.getByText("Connect this app to your other tools")).toBeVisible();
  });

  test("nothing of one company reaches the other one", async ({ page, request }) => {
    await webhooksMock(request, {
      destinations: [{ organization: "org-1", description: "Acme sheet" }],
    });
    await signIn(page, USERS.owner);
    await open(page, "/org/webhooks");
    await expect(page.getByRole("heading", { name: "Acme sheet" })).toBeVisible();
    await switcher(page, "Acme Inc.").click();
    await page.getByRole("menuitemradio", { name: /Globex/ }).click();
    await expect(switcher(page, "Globex")).toBeVisible();
    await open(page, "/org/webhooks");
    await expect(page.getByText("Connect this app to your other tools")).toBeVisible();
    await expect(page.getByRole("heading", { name: "Acme sheet" })).toHaveCount(0);
  });

  test("a member does not manage the webhooks of the company", async ({ page, request }) => {
    await webhooksMock(request);
    await signIn(page, MEMBER);
    await open(page, "/org/webhooks");
    await expect(page.getByTestId("webhooks-board")).toHaveCount(0);
  });

  test("without webhooks in the plan, it offers to change the plan", async ({ page, request }) => {
    await webhooksMock(request, {
      plan: "not_in_plan",
      destinations: [{ organization: "org-1", description: "Old sheet" }],
    });
    await signIn(page, USERS.owner);
    await open(page, "/org/webhooks");
    await expect(page.getByText("Webhooks are not in your plan")).toBeVisible();
    await expect(page.getByTestId("webhook-add")).toHaveCount(0);
    await expect(page.getByRole("heading", { name: "Old sheet" })).toBeVisible();
  });

  test("off, the page does not exist", async ({ page }) => {
    await signIn(page, USERS.owner);
    await open(page, "/org/webhooks");
    await expect(page.getByTestId("webhooks-board")).toHaveCount(0);
  });

  test("on a phone, nothing goes out of the screen", async ({ page, request }) => {
    await webhooksMock(request, {
      destinations: [
        {
          organization: "org-1",
          description: "A long name for a sales spreadsheet",
          state: "failing",
        },
      ],
    });
    await page.setViewportSize({ width: 360, height: 740 });
    await signIn(page, USERS.owner);
    await open(page, "/org/webhooks");
    await expect(page.getByTestId("webhook-destination-1")).toBeVisible();
    expect(await overflow(page)).toBe(0);
    await page.getByTestId("webhook-add").click();
    await expect(dialogOf(page).getByTestId("webhook-url")).toBeVisible();
    expect(await overflow(page)).toBe(0);
  });
});

test.describe("webhooks without companies and of the platform (phase 4)", () => {
  test("without companies, an admin has them in the account", async ({ page, request }) => {
    await webhooksMock(request);
    await signIn(page, USERS.admin);
    await open(page, "/account/webhooks");
    await expect(page.getByRole("heading", { name: "Webhooks" })).toBeVisible();
    await addDestination(page, "https://hook.us1.make.com/abc", "My Make scenario");
    await expect(page.getByRole("heading", { name: "My Make scenario" })).toBeVisible();
    // The team events exist only with companies
    await page.getByTestId("webhook-destination-1-more").click();
    await page.getByRole("menuitem", { name: "Edit" }).click();
    await dialogOf(page).getByTestId("webhook-next").click();
    await dialogOf(page).getByTestId("webhook-events-all").uncheck();
    await expect(dialogOf(page).getByTestId("webhook-event-organization.member_added")).toHaveCount(
      0,
    );
    await expectNoViolations(page, "the events of a person without companies", true);
  });

  test("the super admin has the destinations of the platform in Integrations", async ({
    page,
    request,
  }) => {
    await webhooksMock(request, {
      destinations: [{ owner: USERS.admin, description: "Not the platform's" }],
    });
    await signIn(page, USERS.superAdmin);
    await open(page, "/platform/webhooks");
    await expect(page.getByRole("heading", { name: "Webhooks", level: 1 })).toBeVisible();
    await expect(page.getByText("Connect this app to your other tools")).toBeVisible();
    await expect(page.getByRole("heading", { name: "Not the platform's" })).toHaveCount(0);
    await addDestination(page, "https://ops.example.com/hooks", "Our operations server");
    await expect(page.getByRole("heading", { name: "Our operations server" })).toBeVisible();
    await expectNoViolations(page, "the webhooks of the platform");
  });

  test("only the super admin opens the platform's", async ({ page, request }) => {
    await webhooksMock(request);
    await signIn(page, USERS.admin);
    await open(page, "/platform/webhooks");
    await expect(page.getByTestId("webhooks-board")).toHaveCount(0);
  });

  test("a client has no webhooks by default", async ({ page, request }) => {
    await webhooksMock(request);
    await signIn(page, USERS.client);
    await open(page, "/account/webhooks");
    await expect(page.getByTestId("webhooks-board")).toHaveCount(0);
  });
});
