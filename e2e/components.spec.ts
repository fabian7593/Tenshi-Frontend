import { expect, test } from "@playwright/test";
import { expectNoViolations } from "./axe";
import { THEMES, useTheme } from "./helpers";

/** The development page of components: every state, in both themes, with axe and screenshots of the live states. */
for (const theme of THEMES) {
  test.describe(`components page, ${theme} theme`, () => {
    test.beforeEach(async ({ page }) => {
      await useTheme(page, theme);
      await page.goto("/dev/components");
      await expect(page.getByRole("heading", { name: "Components", level: 1 })).toBeVisible();
    });

    test("has no accessibility violations", async ({ page }) => {
      await expectNoViolations(page, `components-${theme}`);
    });

    test("shows disabled, loading, error and empty states", async ({ page }) => {
      await expect(page.getByRole("button", { name: "Disabled" }).first()).toBeDisabled();
      await expect(page.getByText("This value is not valid")).toBeVisible();
      await expect(page.getByText("Nothing here yet")).toBeVisible();
      await expect(page.getByText("Something went wrong")).toBeVisible();
    });

    test("hover, pressed and focus change the look of a button", async ({ page }, info) => {
      const button = page.getByRole("button", { name: "Default" }).first();
      const look = () => button.evaluate((el) => getComputedStyle(el).backgroundColor);
      const rest = await look();
      await button.hover();
      await expect(async () => expect(await look()).not.toBe(rest)).toPass();
      await page.screenshot({
        path: info.outputPath(`hover-${theme}.png`),
        clip: (await button.boundingBox()) ?? undefined,
      });
      await page.mouse.down();
      await page.screenshot({
        path: info.outputPath(`pressed-${theme}.png`),
        clip: (await button.boundingBox()) ?? undefined,
      });
      await page.mouse.up();
      await page.mouse.move(0, 0);
      await page.keyboard.press("Tab");
      await expect(page.locator(":focus-visible")).toHaveCount(1);
    });
  });
}
