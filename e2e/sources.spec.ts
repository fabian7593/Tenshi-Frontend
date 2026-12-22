import { expect, test, type APIRequestContext } from "@playwright/test";
import { expectNoViolations } from "./axe";
import { E2E } from "./env";
import { THEMES, USERS, open, resetMock, signIn, useTheme } from "./helpers";

/** Turns the AI of the mock on (with its sources). */
const aiOn = (request: APIRequestContext) =>
  request.post(`${E2E.mockUrl}/__ai`, { data: { on: true } });

const PDF = {
  name: "Catalog 2027.pdf",
  mimeType: "application/pdf",
  buffer: Buffer.from("%PDF-1.4 a catalog"),
};

test.beforeEach(async ({ request }) => {
  await resetMock(request);
});

test.describe("what the AI follows and reads (/ai/sources)", () => {
  test("without the module ai there is no Sources in the menu and the page is a 404", async ({
    page,
  }) => {
    await signIn(page, USERS.owner);
    await open(page, "/org/members");
    await expect(page.getByRole("link", { name: "Sources", exact: true })).toHaveCount(0);
    const response = await page.goto("/ai/sources");
    expect(response?.status()).toBe(404);
  });

  test("the company writes its instructions and each person their own, seeing what they add to each message", async ({
    page,
    request,
  }) => {
    await aiOn(request);
    await signIn(page, USERS.owner);
    await open(page, "/org/members");
    await page.getByRole("link", { name: "Sources", exact: true }).first().click();
    await expect(page).toHaveURL(/\/ai\/sources$/);
    await expect(page.getByRole("heading", { name: "Sources of the company" })).toBeVisible();
    // What they add is said in words: nothing about tokens
    await expect(page.locator("main")).not.toContainText("token");

    await page
      .getByLabel("Of the company", { exact: true })
      .fill("We are a bakery in Heredia. Prices in colones.");
    await page.getByRole("button", { name: "Save" }).first().click();
    await expect(page.getByText("Instructions saved.").first()).toBeVisible();
    await page.getByLabel("Mine", { exact: true }).fill("Short bullet points.");
    await page.getByRole("button", { name: "Save" }).last().click();
    await expect(page.getByText("Instructions saved.").last()).toBeVisible();

    // They are kept: a new visit shows them
    await page.reload();
    await expect(page.getByLabel("Of the company", { exact: true })).toHaveValue(
      "We are a bakery in Heredia. Prices in colones.",
    );
    await expect(page.getByLabel("Mine", { exact: true })).toHaveValue("Short bullet points.");
  });

  test("a PDF is read, its cost is seen before adding it, and it is listed until it is removed", async ({
    page,
    request,
  }) => {
    await aiOn(request);
    await signIn(page, USERS.owner);
    await open(page, "/ai/sources");
    await expect(page.getByText("No files yet.", { exact: false })).toBeVisible();
    await expect(page.getByText("0 of 5")).toBeVisible();

    await page.locator('input[type="file"]').setInputFiles(PDF);
    const dialog = page.getByRole("dialog", { name: "Add «Catalog 2027.pdf»" });
    await expect(dialog).toBeVisible();
    await expect(dialog.getByText("Free")).toBeVisible();
    await expect(dialog.getByText(/^About 2 pages of text · /)).toBeVisible();
    await dialog.getByRole("button", { name: "Add" }).click();
    await expect(
      page.getByText("Catalog 2027.pdf was added.", { exact: false }).first(),
    ).toBeVisible();

    const row = page.getByRole("row", { name: /Catalog 2027\.pdf/ });
    await expect(row).toBeVisible();
    // Read once while it is being prepared, then ready by itself
    await expect(row.getByText("Ready")).toBeVisible({ timeout: 15_000 });
    await expect(page.getByText("1 of 5")).toBeVisible();

    // 3.1.27: it opens to read, and who may take it downloads the file itself
    await row.getByRole("button", { name: "Open Catalog 2027.pdf" }).click();
    const reader = page.getByRole("dialog", { name: "Catalog 2027.pdf" });
    await expect(reader.getByTestId("ai-file-text")).toContainText("The text of Catalog 2027.pdf");
    const taken = page.waitForEvent("download");
    await reader.getByTestId("ai-file-download").click();
    // WebKit on Linux writes the spaces of a file name as "_"
    expect((await taken).suggestedFilename().replaceAll("_", " ")).toBe("Catalog 2027.pdf");
    await reader.getByRole("button", { name: "Close" }).first().click();
    await expect(reader).toHaveCount(0);

    await row.getByRole("button", { name: "Remove Catalog 2027.pdf" }).click();
    await page.getByRole("dialog").getByRole("button", { name: "Remove" }).click();
    await expect(page.getByText("Catalog 2027.pdf was removed.").first()).toBeVisible();
    await expect(page.getByRole("row", { name: /Catalog 2027\.pdf/ })).toHaveCount(0);
  });

  test("a scanned PDF is refused in words", async ({ page, request }) => {
    await aiOn(request);
    await signIn(page, USERS.owner);
    await open(page, "/ai/sources");
    await page.locator('input[type="file"]').setInputFiles({ ...PDF, name: "Old scan.pdf" });
    await expect(
      page
        .getByText("The file could not be read: it looks like a photo or a scan, with no text.")
        .first(),
    ).toBeVisible();
    await expect(page.getByRole("dialog")).toHaveCount(0);
  });

  for (const theme of THEMES) {
    test(`the page has no accessibility violations (${theme})`, async ({ page, request }) => {
      await aiOn(request);
      await useTheme(page, theme);
      await signIn(page, USERS.owner);
      await open(page, "/ai/sources");
      await expect(page.getByRole("heading", { name: "Sources of the company" })).toBeVisible();
      await expectNoViolations(page, `ai sources ${theme}`);
    });
  }
});
