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

    test("the new components work with mouse and keyboard", async ({ page }) => {
      // radio: arrow keys move and select
      await page.getByRole("radio", { name: "Free" }).focus();
      await page.keyboard.press("ArrowDown");
      await expect(page.getByRole("radio", { name: "Pro" })).toBeChecked();
      // combobox: type, Enter
      await page.getByRole("combobox", { name: "Country", exact: true }).click();
      await page.getByPlaceholder("Search country").fill("per");
      await page.keyboard.press("Enter");
      await expect(page.getByRole("combobox", { name: "Country", exact: true })).toContainText(
        "Peru",
      );
      // date
      await page.getByLabel("Due date").fill("2026-12-03");
      await expect(page.getByLabel("Due date")).toHaveValue("2026-12-03");
      // money formats on blur
      const price = page.getByRole("textbox", { name: "Price (money)" });
      await price.fill("2500");
      await price.blur();
      await expect(price).toHaveValue("$2,500.00");
      // chips input
      const tags = page.getByRole("textbox", { name: "Tags (chips input)" });
      await tags.fill("newtag");
      await tags.press("Enter");
      await page.getByRole("button", { name: "Remove newtag" }).click();
      await expect(page.getByRole("button", { name: "Remove newtag" })).toHaveCount(0);
      // upload: a wrong type is refused, a good file is listed
      const input = page.getByTestId("file-upload-input");
      await input.setInputFiles({
        name: "x.txt",
        mimeType: "text/plain",
        buffer: Buffer.from("x"),
      });
      await expect(page.getByText("x.txt is not a PDF or PNG")).toBeVisible();
      await input.setInputFiles({
        name: "ok.pdf",
        mimeType: "application/pdf",
        buffer: Buffer.from("x"),
      });
      await expect(page.getByText("ok.pdf", { exact: true })).toBeVisible();
      // copy
      // Only Chromium asks for these permissions; Firefox and WebKit let a click write the clipboard, and refuse the names
      if (test.info().project.name === "chromium") {
        await page.context().grantPermissions(["clipboard-read", "clipboard-write"]);
      }
      await page.getByRole("button", { name: "Copy", exact: true }).click();
      await expect(page.getByRole("button", { name: "Copied" })).toBeVisible();
      // banner closes
      await page.getByRole("button", { name: "Dismiss banner" }).click();
      await expect(page.getByText("Scheduled maintenance")).toHaveCount(0);
      // tabs and accordion
      await page.getByRole("tab", { name: "Billing" }).click();
      await expect(page.getByText("Billing content.")).toBeVisible();
      await page.getByRole("button", { name: "Can I cancel?" }).click();
      await expect(page.getByText("Yes, at any time.")).toBeVisible();
      // progress, stat card and description list are there
      await expect(page.getByRole("progressbar", { name: "Upload", exact: true })).toBeVisible();
      await expect(page.getByText("Revenue")).toBeVisible();
      await expect(page.locator("dl dd", { hasText: "ana@example.com" }).last()).toBeVisible();
      await expectNoViolations(page, `components-new-${theme}`);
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
      // A click before the app router starts loses its hash: the router writes the first URL back when it starts
      // (more often on a busy machine). Click again until the hash is there.
      await expect(async () => {
        await index.getByRole("link", { name: group, exact: true }).click();
        await expect(page).toHaveURL(new RegExp(`#${group.toLowerCase()}$`), { timeout: 1000 });
      }).toPass({ timeout: 10_000 });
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

  test("scrolling to a component marks it in the index", async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto("/dev/components");
    const index = page.getByRole("navigation", { name: "Components index" });
    await page.locator("#combobox").scrollIntoViewIfNeeded();
    await page.evaluate(() => {
      const top = document.getElementById("combobox")?.getBoundingClientRect().top ?? 0;
      window.scrollBy(0, top - 70);
    });
    await expect(index.getByRole("link", { name: "Combobox", exact: true })).toHaveAttribute(
      "aria-current",
      "true",
    );
    await expect(index.getByRole("link", { name: "Forms", exact: true })).toHaveAttribute(
      "aria-current",
      "true",
    );
    await expect(index.getByRole("link", { name: "Combobox", exact: true })).toBeInViewport();
    await expect(page).toHaveURL(/#combobox$/);
  });

  for (const width of [1280, 390]) {
    test(`at ${width}px a clicked title is not hidden under the bar`, async ({ page }) => {
      await page.setViewportSize({ width, height: 800 });
      await page.goto("/dev/components");
      // Wait until the page is hydrated (the gallery measured its bar): a click before that follows the link, and then the
      // router of Next.js writes back the address it read when it started, without the hash
      await page.waitForFunction(
        () => document.documentElement.style.getPropertyValue("--gallery-top") !== "",
      );
      const open = async () => {
        if (width < 1024) {
          await page.getByRole("button", { name: "Index" }).click();
          return page.getByRole("navigation", { name: "Components menu" });
        }
        return page.getByRole("navigation", { name: "Components index" });
      };
      for (const [link, id] of [
        ["Layers", "layers"],
        ["Stepper", "stepper"],
        ["Combobox", "combobox"],
      ] as const) {
        await (await open()).getByRole("link", { name: link, exact: true }).click();
        await expect(page).toHaveURL(new RegExp(`#${id}$`));
        const target = page.locator(id === "layers" ? "h2#layers" : `#${id}`);
        await expect(target).toBeInViewport();
        await page.waitForTimeout(300);
        const gap = await target.evaluate((el) => {
          const bar = document.querySelector("header")?.getBoundingClientRect().bottom ?? 0;
          return el.getBoundingClientRect().top - bar;
        });
        expect(gap).toBeGreaterThanOrEqual(0);
      }
    });
  }

  test("every component of the page has its own titled card", async ({ page }) => {
    await page.goto("/dev/components");
    const cards = page.locator("article[data-showcase]");
    expect(await cards.count()).toBeGreaterThanOrEqual(44);
    for (const card of await cards.all()) {
      await expect(card.getByRole("heading", { level: 3 }).first()).toBeAttached();
    }
  });

  test("on a phone the index is a menu", async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 800 });
    await page.goto("/dev/components");
    await expect(page.getByRole("navigation", { name: "Components index" })).toBeHidden();
    for (const group of GROUPS) {
      await page.getByRole("button", { name: "Index" }).click();
      await page
        .getByRole("navigation", { name: "Components menu" })
        .getByRole("link", { name: group, exact: true })
        .click();
      await expect(page).toHaveURL(new RegExp(`#${group.toLowerCase()}$`));
      await expect(page.getByRole("heading", { name: group, level: 2 })).toBeInViewport();
    }
  });
});
