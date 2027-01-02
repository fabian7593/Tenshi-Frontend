import { expect, test } from "@playwright/test";
import { E2E } from "./env";
import {
  open,
  USERS,
  alerts,
  emailTokens,
  openOtherSession,
  resetMock,
  signIn,
  visible,
} from "./helpers";
import { TEST_CODE, TEST_PASSWORD } from "./mock-backend/users";
import { phrase } from "./project";

test.beforeEach(async ({ request }) => {
  await resetMock(request);
});

test.describe("public account flows", () => {
  test("sign-in links to recovery and registration and offers the provider that is on", async ({
    page,
  }) => {
    await open(page, "/sign-in");
    await expect(page.getByRole("link", { name: "Forgot your password?" })).toBeVisible();
    await expect(page.getByRole("link", { name: "Create an account" })).toBeVisible();
    await expect(page.getByRole("link", { name: "Continue with Google" })).toHaveAttribute(
      "href",
      "/oauth/google/start",
    );
    // Every provider the backend lists, also the ones of the project; the web has no list of its own
    await expect(page.getByRole("link", { name: "Continue with GitHub" })).toBeVisible();
    await expect(page.getByRole("link", { name: /Continue with LinkedIn/ })).toHaveCount(0);
  });

  test("register validates in the browser, then the link of the email confirms the account", async ({
    page,
    request,
  }) => {
    await open(page, "/register");
    await page.getByRole("button", { name: "Create account" }).click();
    await expect(page.getByText("This field is required.").first()).toBeVisible();
    await page.getByLabel("First name", { exact: true }).fill("Nina");
    await page.getByLabel("Last name", { exact: true }).fill("Nuevo");
    await page.getByLabel("Email", { exact: true }).fill("nina@example.com");
    await page.getByLabel("Password", { exact: true }).fill("weak");
    await page.getByRole("button", { name: "Create account" }).click();
    await expect(page.getByText(/does not meet every rule/)).toBeVisible();
    await page.getByLabel("Password", { exact: true }).fill("Password1!");
    await page.getByRole("button", { name: "Create account" }).click();
    await expect(page.getByText("That password is too common.")).toBeVisible();
    await page.getByLabel("Password", { exact: true }).fill(TEST_PASSWORD);
    for (const rule of [
      "8 to 128 characters",
      "An uppercase letter",
      "A lowercase letter",
      "A number",
      "A symbol, such as ! # $ ? or -",
    ]) {
      await expect(page.getByText(rule).locator("..")).toHaveAttribute("data-met", "true");
    }
    await page.getByRole("button", { name: "Create account" }).click();
    await expect(page.getByRole("heading", { name: "Check your email" })).toBeVisible();
    const { register } = await emailTokens(request);
    expect(register).not.toBeNull();
    await open(page, `/confirm/${register ?? ""}`);
    await expect(page.getByRole("heading", { name: "Your account is confirmed" })).toBeVisible();
    await open(page, `/confirm/${register ?? ""}`);
    await expect(page.getByRole("heading", { name: "This link no longer works" })).toBeVisible();
    await expect(page.getByRole("button", { name: "Send me another link" })).toBeVisible();
  });

  test("forgot password says the same thing for any email, and the link ends every session", async ({
    page,
    request,
  }) => {
    for (const email of ["nobody@example.com", USERS.client]) {
      await open(page, "/forgot-password");
      await page.getByLabel("Email", { exact: true }).fill(email);
      await page.getByRole("button", { name: "Send the link" }).click();
      await expect(page.getByText(/If an account exists for that email/)).toBeVisible();
    }
    await open(page, "/sign-in");
    await signIn(page, USERS.client);
    await open(page, "/forgot-password");
    const { forgot } = await emailTokens(request);
    await open(page, `/reset-password/${forgot ?? ""}`);
    await page.getByLabel("New password", { exact: true }).fill("short");
    await page.getByRole("button", { name: "Change the password" }).click();
    await expect(page.getByText(/does not meet every rule/)).toBeVisible();
    await page.getByLabel("New password", { exact: true }).fill(`${TEST_PASSWORD}-2`);
    await page.getByRole("button", { name: "Change the password" }).click();
    await expect(page).toHaveURL(/\/sign-in\?reset=1/);
    await expect(
      page.getByText("Your password was changed. Sign in with the new one."),
    ).toBeVisible();
    await open(page, `/reset-password/${forgot ?? ""}`);
    await expect(page.getByRole("heading", { name: "This link does not work" })).toBeVisible();
    await open(page, "/account");
    await expect(page).toHaveURL(/\/sign-in/);
  });

  test("the social sign-in goes through the provider and lands signed in", async ({ page }) => {
    await open(page, "/sign-in");
    await page.getByRole("link", { name: "Continue with Google" }).click();
    // The first page is of the project: what says they are in is their menu
    await expect(page).not.toHaveURL(/\/(sign-in|oauth)/);
    await expect(page.getByRole("button", { name: /^Menu of / })).toBeVisible();
  });

  test("the callback refuses a code in a browser that did not start the sign-in", async ({
    page,
  }) => {
    await open(page, `${E2E.webOrigin}/oauth/callback?code=good-code&provider=google`);
    await expect(page).toHaveURL(/\/sign-in\?oauth=failed/);
    await expect(alerts(page)).toContainText("We could not sign you in with that provider");
  });
});

test.describe("account pages", () => {
  test("every role edits its own profile (name, phone, language, picture) and it persists", async ({
    page,
  }) => {
    await signIn(page, USERS.client);
    await open(page, "/account");
    await expect(page.getByRole("heading", { name: "Your account" })).toBeVisible();
    await expect(page.getByLabel("First name", { exact: true })).toHaveValue("Ana");
    // The email is said in words: it changes in its own card, with a link
    await expect(page.getByText(/^You sign in with /)).toBeVisible();
    await expect(page.getByText(/cannot edit the profile/)).toHaveCount(0);
    await page.getByLabel("First name", { exact: true }).fill("Anita");
    await page.getByLabel("Phone", { exact: true }).fill("8888 7777");
    // The picture is a rare option: folded until it is opened
    await page.getByText("Add a picture", { exact: true }).click();
    await page
      .getByLabel("Web address of the picture", { exact: true })
      .fill("javascript:alert(1)");
    await page.getByRole("button", { name: "Save changes" }).click();
    await expect(page.getByText(/^Enter a link that starts with https/)).toBeVisible();
    await page
      .getByLabel("Web address of the picture", { exact: true })
      .fill("https://example.com/ana.png");
    await page.getByRole("button", { name: "Save changes" }).click();
    await expect(page.getByText("Saved.", { exact: true })).toBeVisible();
    await page.reload();
    await expect(page.getByLabel("First name", { exact: true })).toHaveValue("Anita");
    await expect(page.getByLabel("Phone", { exact: true })).toHaveValue("8888 7777");
    await page.getByText("Add a picture", { exact: true }).click();
    await expect(page.getByLabel("Web address of the picture", { exact: true })).toHaveValue(
      "https://example.com/ana.png",
    );
  });

  test("the password needs the current one, shows the rules and says the other sessions closed", async ({
    page,
  }) => {
    await signIn(page, USERS.client);
    await open(page, "/account/security");
    const current = page.getByLabel("Current password", { exact: true });
    const next = page.getByLabel("New password", { exact: true });
    const change = page.getByRole("button", { name: "Change the password" });
    await current.fill("not-my-password");
    await next.fill("Newpass1!word");
    await change.click();
    await expect(page.getByText("The current password is not correct.")).toBeVisible();
    await current.fill(TEST_PASSWORD);
    await next.fill("weak");
    await change.click();
    await expect(page.getByText("The password is too short.")).toBeVisible();
    await next.fill(TEST_PASSWORD);
    await change.click();
    await expect(
      page.getByText("The new password must be different from the current one."),
    ).toBeVisible();
    await next.fill("Newpass1!word");
    await change.click();
    await expect(page.getByText(/other sessions were closed/)).toBeVisible();
    await expect(current).toHaveValue("");
    await expect(page).toHaveURL(/\/account\/security/);
  });
  test("2FA: scan, confirm with a code, save the recovery codes, then turn it off with a code", async ({
    page,
  }) => {
    await signIn(page, USERS.client);
    await open(page, "/account/security");
    await expect(page.getByText("Off", { exact: true })).toBeVisible();
    await page.getByRole("button", { name: "Turn on" }).click();
    await page.getByRole("button", { name: "Continue" }).click();
    await expect(page.getByRole("img", { name: /QR code/ })).toBeVisible();
    await expect(page.getByText("JBSWY3DPEHPK3PXP")).toBeVisible();
    await page.getByLabel("Digit 1 of 6", { exact: true }).click();
    await page.keyboard.type("000000");
    await page.getByRole("button", { name: "Turn on" }).click();
    await expect(alerts(page)).toBeVisible();
    await page.getByLabel("Digit 1 of 6", { exact: true }).click();
    await page.keyboard.type(TEST_CODE);
    await page.getByRole("button", { name: "Turn on" }).click();
    await expect(page.getByText(/Save these recovery codes now/)).toBeVisible();
    await expect(page.getByText("ABCD-0000-WXYZ")).toBeVisible();
    await expect(page.getByRole("button", { name: "Done" })).toBeDisabled();
    await page.getByLabel("I saved my recovery codes", { exact: true }).check();
    await page.getByRole("button", { name: "Done" }).click();
    await expect(page.getByText("10 recovery codes left")).toBeVisible();
    await page.getByRole("button", { name: "Turn off" }).click();
    const dialog = page.getByRole("dialog", { name: "Turn off two-factor authentication?" });
    await dialog.getByLabel("Password", { exact: true }).fill("wrong-password");
    await dialog.getByLabel("Verification code", { exact: true }).fill(TEST_CODE);
    await dialog.getByRole("button", { name: "Turn off" }).click();
    await expect(dialog.getByRole("alert")).toContainText("That password or code is not right.");
    await dialog.getByLabel("Password", { exact: true }).fill(TEST_PASSWORD);
    await dialog.getByRole("button", { name: "Turn off" }).click();
    await expect(page.getByRole("button", { name: "Turn on" })).toBeVisible();
  });

  test("sessions: the current one is marked and closing another removes it at once", async ({
    page,
    request,
  }) => {
    await openOtherSession(request, USERS.client);
    await signIn(page, USERS.client);
    await open(page, "/account/sessions");
    const items = page.getByRole("listitem").filter({ hasText: /Mock browser|Other device/ });
    await expect(items).toHaveCount(2);
    await expect(page.getByText("This session")).toHaveCount(1);
    await items.filter({ hasText: "Other device" }).getByRole("button", { name: "Close" }).click();
    await page
      .getByRole("dialog", { name: "Close this session?" })
      .getByRole("button", { name: "Close session" })
      .click();
    await expect(items).toHaveCount(1);
    await expect(page.getByText("Other device")).toHaveCount(0);
  });

  test("privacy: export, consents and deleting the account with the typed email", async ({
    page,
  }) => {
    await signIn(page, USERS.client);
    await open(page, "/account/privacy");
    const download = page.waitForEvent("download");
    await page.getByRole("link", { name: "Download the file" }).click();
    expect((await download).suggestedFilename()).toMatch(/^personal-data-\d{4}-\d{2}-\d{2}\.json$/);
    // The news are chosen in one place only: Preferences
    await expect(
      page.getByRole("switch", {
        name: phrase("account", "account.privacy.consents.marketing.title"),
      }),
    ).toHaveCount(0);
    await page.getByRole("link", { name: "Go to Preferences" }).click();
    await expect(page).toHaveURL(/\/account\/preferences/);
    const news = page.getByRole("switch", { name: phrase("account", "account.news.label") });
    const before = await news.getAttribute("aria-checked");
    await news.click();
    await expect(news).toHaveAttribute("aria-checked", before === "true" ? "false" : "true");
    await open(page, "/account/privacy");
    await page.getByRole("button", { name: "Delete my account" }).click();
    const dialog = page.getByRole("dialog", { name: "Delete your account?" });
    const confirm = dialog.getByRole("button", { name: "Delete forever" });
    await expect(confirm).toBeDisabled();
    await dialog.getByLabel(`Type ${USERS.client} to confirm`).fill(USERS.client);
    await dialog.getByLabel("Password", { exact: true }).fill(TEST_PASSWORD);
    await confirm.click();
    await expect(page).toHaveURL(/\/sign-in/);
  });

  test("the last super admin cannot delete itself: its message is shown", async ({ page }) => {
    await signIn(page, USERS.superAdmin);
    await open(page, "/account/privacy");
    await page.getByRole("button", { name: "Delete my account" }).click();
    const dialog = page.getByRole("dialog", { name: "Delete your account?" });
    await dialog.getByLabel(`Type ${USERS.superAdmin} to confirm`).fill(USERS.superAdmin);
    await dialog.getByLabel("Password", { exact: true }).fill(TEST_PASSWORD);
    await dialog.getByRole("button", { name: "Delete forever" }).click();
    await expect(dialog.getByRole("alert")).toContainText(
      "The last super admin cannot be removed or changed.",
    );
  });

  test("preferences save the theme at once", async ({ page }) => {
    await signIn(page, USERS.client);
    await open(page, "/account/preferences");
    await page.getByRole("combobox", { name: "Theme" }).click();
    await page.getByRole("option", { name: "Dark" }).click();
    await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
  });
});

test("the sidebar collapses to icons and remembers it", async ({ page }) => {
  test.skip(
    test.info().project.name === "webkit",
    "covered in the other two; the cookie check is the same",
  );
  await signIn(page, USERS.superAdmin);
  await page.setViewportSize({ width: 1440, height: 900 });
  await visible(page, "button", "Collapse the menu").click();
  await expect(page.getByRole("complementary")).toHaveAttribute("data-collapsed", "true");
  // Icons only, the name stays for screen readers (the start page of the platform has a card "Users" too)
  await expect(page.getByRole("complementary").getByRole("link", { name: "Users" })).toBeVisible();
  await page.reload();
  await expect(page.getByRole("complementary")).toHaveAttribute("data-collapsed", "true");
  await visible(page, "button", "Expand the menu").click();
  await expect(page.getByRole("complementary")).not.toHaveAttribute("data-collapsed", "true");
});

test("the role shows under the email of the account menu and, with what it can do, on the profile", async ({
  page,
}) => {
  await signIn(page, USERS.owner);
  await visible(page, "button", "Menu of Olga Owner").click();
  await expect(page.getByTestId("role-line").and(page.locator(":visible"))).toContainText(
    "Owner at",
  );
  await page.keyboard.press("Escape");

  await open(page, "/account");
  const summary = page.getByTestId("role-summary");
  await expect(summary).toContainText("Owner");
  await summary.getByRole("button", { name: "What Owner can do" }).hover();
  await expect(page.getByText("Owner of the company: manages the team")).toBeVisible();
  await expect(summary).toContainText(
    "Only the people who manage the team of this company can change it.",
  );
});

test.describe("which notices to receive", () => {
  test("a person turns off the email of the payments and it stays off", async ({ page }) => {
    await signIn(page, USERS.client);
    await open(page, "/account/notifications");
    await page.getByRole("link", { name: "Choose what to receive" }).click();
    const card = page.locator("#notices");
    await expect(card.getByText("Security", { exact: true })).toBeVisible();
    // Security has no switch: nobody can turn it off
    await expect(card.locator('[data-topic="security"]').getByRole("switch")).toHaveCount(0);
    const email = card.getByRole("switch", { name: "Payments: Email" });
    await expect(email).toHaveAttribute("aria-checked", "true");
    await email.click();
    await expect(email).toHaveAttribute("aria-checked", "false");
    await page.reload();
    await expect(card.getByRole("switch", { name: "Payments: Email" })).toHaveAttribute(
      "aria-checked",
      "false",
    );
    await expect(card.getByRole("switch", { name: "Messages: Email" })).toHaveAttribute(
      "aria-checked",
      "true",
    );
  });
});
