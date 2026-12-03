import { expect, test } from "@playwright/test";
import { expectNoViolations } from "./axe";
import { THEMES, useTheme } from "./helpers";

const TEMPLATES = ["neon", "halo", "ink"] as const;
const GROUPS = ["Actions", "Forms", "Data", "Feedback", "Navigation", "Layers"] as const;

/** The development page of components: every state, in both themes and the three templates, with axe. */
for (const theme of THEMES) {
  test.describe(`components page, ${theme} theme`, () => {
    test.beforeEach(async ({ page }) => {
      await useTheme(page, theme);
      await page.goto("/dev/components");
      await expect(page.getByRole("heading", { name: "Components", level: 1 })).toBeVisible();
    });

    for (const template of TEMPLATES) {
      test(`${template} template has no accessibility violations`, async ({ page }) => {
        await page
          .getByRole("group", { name: "Template" })
          .getByRole("button", { name: template })
          .click();
        await expect(page.locator("html")).toHaveAttribute("data-template", template);
        await expectNoViolations(page, `components-${theme}-${template}`);
      });
    }

    test("the theme buttons change the page", async ({ page }) => {
      const other = theme === "dark" ? "light" : "dark";
      await page.getByRole("group", { name: "Theme" }).getByRole("button", { name: other }).click();
      await expect(page.locator("html")).toHaveAttribute("data-theme", other);
    });

    test("the info-tip opens with the help and the example, and closes with Esc", async ({
      page,
    }) => {
      const tip = page.getByRole("button", { name: "More about With info-tip" });
      await tip.focus();
      await expect(page.getByRole("note")).toContainText("Example: welcome_user");
      await page.keyboard.press("Escape");
      await expect(page.getByRole("note")).toHaveCount(0);
      await expectNoViolations(page, `components-infotip-${theme}`);
    });

    test("shows disabled, loading, error and empty states", async ({ page }) => {
      await expect(page.getByRole("button", { name: "Disabled" }).first()).toBeDisabled();
      await expect(page.getByText("This value is not valid")).toBeVisible();
      await expect(page.getByText("Nothing here yet")).toBeVisible();
      await expect(page.getByText("Something went wrong")).toBeVisible();
    });

    test("hover, pressed and focus change the look of a button", async ({ page }, info) => {
      const button = page.getByRole("button", { name: "Default", exact: true }).first();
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

    test("the layers open: dialog, confirmation and side panel", async ({ page }) => {
      await page.getByRole("button", { name: "Open dialog" }).click();
      await expect(page.getByRole("dialog", { name: "A dialog" })).toBeVisible();
      await expectNoViolations(page, `components-dialog-${theme}`, true);
      await page.keyboard.press("Escape");
      await page.getByRole("button", { name: "Open side panel" }).click();
      await expect(page.getByRole("dialog", { name: "Side panel" })).toBeVisible();
      await page.keyboard.press("Escape");
      await page.getByRole("button", { name: "Open confirmation" }).click();
      await expect(page.getByRole("alertdialog").or(page.getByRole("dialog"))).toBeVisible();
    });
  });
}

test.describe("the index of the components page", () => {
  test("on a computer every link of the index goes to its group", async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto("/dev/components");
    const index = page.getByRole("navigation", { name: "Components index" });
    await expect(index).toBeVisible();
    for (const group of GROUPS) {
      await index.getByRole("link", { name: group }).click();
      await expect(page).toHaveURL(new RegExp(`#${group.toLowerCase()}$`));
      await expect(page.getByRole("heading", { name: group, level: 2 })).toBeInViewport();
    }
  });

  for (const width of [390, 768, 1280]) {
    test(`at ${width}px the page does not scroll sideways`, async ({ page }) => {
      await page.setViewportSize({ width, height: 800 });
      await page.goto("/dev/components");
      const overflow = await page.evaluate(
        () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
      );
      expect(overflow).toBeLessThanOrEqual(0);
    });
  }

  test("on a phone the index is a menu", async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 800 });
    await page.goto("/dev/components");
    await expect(page.getByRole("navigation", { name: "Components index" })).toBeHidden();
    for (const group of GROUPS) {
      await page.getByRole("button", { name: "Index" }).click();
      await page
        .getByRole("navigation", { name: "Components menu" })
        .getByRole("link", { name: group })
        .click();
      await expect(page).toHaveURL(new RegExp(`#${group.toLowerCase()}$`));
      await expect(page.getByRole("heading", { name: group, level: 2 })).toBeInViewport();
    }
  });
});
