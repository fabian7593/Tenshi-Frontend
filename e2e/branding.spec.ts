import { expect, test, type APIRequestContext, type Page } from "@playwright/test";
import { expectNoViolations } from "./axe";
import { E2E } from "./env";
import { THEMES, USERS, open, resetMock, signIn, useTheme } from "./helpers";
import { logo } from "./picture";

const OTHER_OWNER = "omar.owner@example.com";

/** What the mock does next with the tenancy: the branding switch, the plan level of the companies, the uploads. */
const tenancy = (request: APIRequestContext, data: Record<string, unknown>) =>
  request.post(`${E2E.mockUrl}/__tenancy`, { data });

test.beforeEach(async ({ request }) => {
  await resetMock(request);
});

/** The code of a color is folded under the ready colors and the picker. */
async function writeColor(page: Page, value: string): Promise<void> {
  const code = page.getByLabel("Color code", { exact: true });
  if (!(await code.isVisible())) await page.getByText("Write the code of the color").click();
  await code.fill(value);
}

const save = (page: Page) => page.getByRole("button", { name: "Save brand" }).click();

test.describe("the brand of the company", () => {
  test("with the switch off there is no Brand tab and no page", async ({ page }) => {
    await signIn(page, USERS.owner);
    await open(page, "/org/members");
    await expect(page.getByRole("link", { name: "Brand" })).toHaveCount(0);
    const response = await page.goto("/org/brand");
    expect(response?.status()).toBe(404);
  });

  test("basic: name and color apply to the shell; the address and powered by are not offered", async ({
    page,
    request,
  }) => {
    await tenancy(request, { branding: "basic" });
    await signIn(page, USERS.owner);
    await open(page, "/org/brand");
    await expect(page.getByTestId("brand-form")).toBeVisible();
    await expect(page.getByLabel("Address", { exact: true })).toHaveCount(0);
    await expect(page.getByLabel("Hide “powered by”")).toHaveCount(0);

    await page.getByLabel("Display name", { exact: true }).fill("Acme Studio");
    await writeColor(page, "#2563eb");
    // Both themes are judged in words before saving
    await expect(page.getByTestId("color-checks")).toContainText("reads well");
    await save(page);
    await expect(page.getByText("Brand saved.").first()).toBeVisible();
    await open(page, "/org/brand");
    await expect(page.getByLabel("Display name", { exact: true })).toHaveValue("Acme Studio");
    // The shell wears the name of the company brand
    await expect(page.locator("aside").getByText("Acme Studio").first()).toBeVisible();
    // And so does the tab of the browser, on every page of the session
    await expect(page).toHaveTitle(/Acme Studio$/);
    await open(page, "/billing");
    await expect(page).toHaveTitle(/Acme Studio$/);
  });

  test("a color with low contrast is refused on its own field, and the preview shows both themes", async ({
    page,
    request,
  }) => {
    await tenancy(request, { branding: "white_label" });
    await signIn(page, USERS.owner);
    await open(page, "/org/brand");
    const accent = page.getByLabel("Color code", { exact: true });
    await writeColor(page, "#ffee00");
    await expect(page.getByTestId("color-checks")).toContainText("hard to read");
    await expect(page.getByTestId("preview-light")).toBeVisible();
    await expect(page.getByTestId("preview-dark")).toBeVisible();
    await save(page);
    await expect(page.getByText("not readable enough on one of the themes")).toBeVisible();
    // Nothing was saved
    await open(page, "/org/brand");
    await expect(accent).toHaveValue("");
    // A text that is not a color is told apart before sending
    await writeColor(page, "blue");
    await expect(page.getByText("Write a color like #1a73e8.")).toBeVisible();
  });

  test("the logo goes up, shows in the shell and comes off; a wrong file is refused", async ({
    page,
    request,
  }) => {
    await tenancy(request, { branding: "white_label" });
    await signIn(page, USERS.owner);
    await open(page, "/org/brand");
    await expect(page.getByTestId("logo-current")).toHaveCount(0);

    await page.getByTestId("logo-input").setInputFiles({
      name: "notes.txt",
      mimeType: "text/plain",
      buffer: Buffer.from("not a picture"),
    });
    await expect(page.getByText("That file is not a PNG, JPEG or WebP image.")).toBeVisible();

    await page.getByTestId("logo-input").setInputFiles(logo());
    await expect(page.getByTestId("logo-current")).toBeVisible();
    // The image comes from this web, never from the backend
    await expect(page.getByTestId("logo-current")).toHaveAttribute("src", /^\/brand\/logo\//);
    await expect(page.getByTestId("logo-current")).toHaveJSProperty("complete", true);
    expect(
      await page
        .getByTestId("logo-current")
        .evaluate((image: HTMLImageElement) => image.naturalWidth),
    ).toBeGreaterThan(0);

    await page.getByRole("button", { name: "Remove logo" }).click();
    await expect(page.getByTestId("logo-current")).toHaveCount(0);
    await expect(page.getByText("No logo yet")).toBeVisible();
  });

  test("uploads that are off say so instead of offering the button", async ({ page, request }) => {
    await tenancy(request, { branding: "white_label", uploads: false });
    await signIn(page, USERS.owner);
    await open(page, "/org/brand");
    await expect(page.getByTestId("logo-input")).toHaveCount(0);
    await expect(page.getByText("Uploading a logo is not available right now.")).toBeVisible();
  });

  test("a plan without brand shows what is missing and offers Change plan", async ({
    page,
    request,
  }) => {
    await tenancy(request, { branding: "white_label", plan: { "org-1": "none" } });
    await signIn(page, USERS.owner);
    await open(page, "/org/brand");
    const block = page.getByTestId("plan-block");
    await expect(block).toContainText("does not include your own brand");
    await block.getByRole("link", { name: "Change plan" }).click();
    await expect(page).toHaveURL(/\/billing/);
  });

  test("a plan with basic brand hides the white label fields and says why", async ({
    page,
    request,
  }) => {
    await tenancy(request, { branding: "white_label", plan: { "org-1": "basic" } });
    await signIn(page, USERS.owner);
    await open(page, "/org/brand");
    await expect(page.getByLabel("Address", { exact: true })).toHaveCount(0);
    await expect(page.getByTestId("plan-white-label")).toContainText(
      "need a plan with white label",
    );
  });

  test("an address that is taken or given up is refused on its field, and a change warns", async ({
    page,
    request,
    browser,
  }) => {
    await tenancy(request, { branding: "white_label" });
    // Another company opens its brand, so it has an address of its own
    const other = await browser.newContext();
    const second = await other.newPage();
    await signIn(second, OTHER_OWNER);
    await open(second, "/org/brand");
    const taken = await second.getByRole("textbox", { name: "Address" }).inputValue();
    expect(taken).not.toBe("");

    await signIn(page, USERS.owner);
    await open(page, "/org/brand");
    const address = page.getByRole("textbox", { name: "Address" });
    const mine = await address.inputValue();
    await address.fill(taken);
    await expect(page.getByText(/old link stops working/)).toBeVisible();
    await save(page);
    await expect(page.getByText("already used by another company")).toBeVisible();

    // An address given up waits before another company can take it
    await address.fill("acme-new");
    await save(page);
    await expect(page.getByText("Brand saved.").first()).toBeVisible();
    await open(second, "/org/brand");
    await second.getByRole("textbox", { name: "Address" }).fill(mine);
    await second.getByRole("button", { name: "Save brand" }).click();
    await expect(second.getByText(/is on hold until/)).toBeVisible();
    await other.close();
  });
});

test.describe("the sign-in page of a company", () => {
  test("shows the brand of the company, and an unknown address shows the normal sign-in", async ({
    page,
    request,
    browser,
  }) => {
    await tenancy(request, { branding: "white_label" });
    await signIn(page, USERS.owner);
    await open(page, "/org/brand");
    await page.getByLabel("Display name", { exact: true }).fill("Acme Studio");
    await writeColor(page, "#2563eb");
    await page.getByRole("textbox", { name: "Address" }).fill("acme-studio");
    await page.getByTestId("logo-input").setInputFiles(logo());
    await expect(page.getByTestId("logo-current")).toBeVisible();
    await save(page);
    await expect(page.getByText("Brand saved.").first()).toBeVisible();

    const visitor = await browser.newContext({ viewport: { width: 1366, height: 800 } });
    const anonymous = await visitor.newPage();
    await anonymous.goto("/o/acme-studio/sign-in");
    const panel = anonymous.getByTestId("branded-panel");
    await expect(panel).toContainText("Acme Studio");
    await expect(anonymous.getByTestId("branded-logo")).toHaveAttribute("src", /^\/brand\/logo\//);
    expect(
      await anonymous
        .getByTestId("branded-logo")
        .evaluate((image: HTMLImageElement) => image.complete && image.naturalWidth > 0),
    ).toBe(true);
    await expect(panel).toContainText("Powered by");
    // The page still signs in
    await expect(anonymous.getByRole("button", { name: "Sign in" })).toBeVisible();

    // An address that does not exist is the normal page of the app, not an error
    await anonymous.goto("/o/nobody-here/sign-in");
    await expect(anonymous.getByRole("button", { name: "Sign in" })).toBeVisible();
    await expect(anonymous.getByTestId("branded-panel")).toHaveCount(0);

    // With "powered by" hidden the line is gone
    await open(page, "/org/brand");
    await page.getByLabel("Hide “powered by”").check();
    await save(page);
    await expect(page.getByText("Brand saved.").first()).toBeVisible();
    await anonymous.goto("/o/acme-studio/sign-in");
    await expect(anonymous.getByTestId("branded-panel")).not.toContainText("Powered by");
    await visitor.close();
  });

  test("a company without white label has no branded page", async ({ page, request, browser }) => {
    await tenancy(request, { branding: "basic" });
    await signIn(page, USERS.owner);
    const visitor = await browser.newContext();
    const anonymous = await visitor.newPage();
    await anonymous.goto("/o/acme-inc/sign-in");
    await expect(anonymous.getByTestId("branded-panel")).toHaveCount(0);
    await expect(anonymous.getByRole("button", { name: "Sign in" })).toBeVisible();
    await visitor.close();
  });
});

test.describe("the brand page on every screen", () => {
  test("keyboard: the fields and buttons are reached in order and the save works", async ({
    page,
    request,
  }) => {
    await tenancy(request, { branding: "white_label" });
    await signIn(page, USERS.owner);
    await open(page, "/org/brand");
    await page.getByLabel("Display name", { exact: true }).focus();
    await page.keyboard.type("Keys Co");
    // A ready color is a button: Tab reaches it and Enter chooses it
    const blue = page.getByRole("button", { name: "Blue", exact: true });
    await blue.focus();
    await page.keyboard.press("Enter");
    await expect(blue).toHaveAttribute("aria-pressed", "true");
    await expect(page.getByTestId("color-checks")).toContainText("reads well");
    await page.getByRole("button", { name: "Save brand" }).focus();
    await page.keyboard.press("Enter");
    await expect(page.getByText("Brand saved.").first()).toBeVisible();
  });

  test("phone: no horizontal scroll at 390 and both previews fit", async ({ page, request }) => {
    await tenancy(request, { branding: "white_label" });
    await page.setViewportSize({ width: 390, height: 844 });
    await signIn(page, USERS.owner);
    await open(page, "/org/brand");
    await writeColor(page, "#2563eb");
    await expect(page.getByTestId("preview-dark")).toBeVisible();
    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
    );
    expect(overflow).toBeLessThanOrEqual(0);
  });

  for (const theme of THEMES) {
    test(`passes axe, ${theme} theme`, async ({ page, request }) => {
      await tenancy(request, { branding: "white_label" });
      await useTheme(page, theme);
      await signIn(page, USERS.owner);
      await open(page, "/org/brand");
      await writeColor(page, "#2563eb");
      await expectNoViolations(page, `brand ${theme}`);
      await tenancy(request, { branding: "white_label", plan: { "org-1": "none" } });
      await open(page, "/org/brand");
      await expectNoViolations(page, `brand no plan ${theme}`);
    });
  }

  test("the sign-in of a company passes axe in both themes", async ({ page, request, browser }) => {
    await tenancy(request, { branding: "white_label" });
    await signIn(page, USERS.owner);
    await open(page, "/org/brand");
    await writeColor(page, "#2563eb");
    await save(page);
    await expect(page.getByText("Brand saved.").first()).toBeVisible();
    const slug = await page.getByRole("textbox", { name: "Address" }).inputValue();
    for (const theme of THEMES) {
      const visitor = await browser.newContext();
      await visitor.addCookies([{ name: "tenshi_theme", value: theme, url: E2E.webOrigin }]);
      const anonymous = await visitor.newPage();
      await anonymous.goto(`/o/${slug}/sign-in`);
      await expect(anonymous.getByTestId("branded-panel")).toBeVisible();
      await expectNoViolations(anonymous, `company sign-in ${theme}`);
      await visitor.close();
    }
  });
});
