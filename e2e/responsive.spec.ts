import { expect, test, type Page } from "@playwright/test";
import { LANGUAGES, USERS, open, resetMock, signIn, speak } from "./helpers";

const WIDTHS = [320, 375, 414, 768, 1024, 1280, 1440, 1920, 2560];

test.beforeEach(async ({ request }) => {
  await resetMock(request);
});

const pageOverflow = (page: Page) =>
  page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);

/** Elements whose text or box sticks out of the viewport at the right (nothing may be cut). */
const cutOff = (page: Page) =>
  page.evaluate(() => {
    const limit = document.documentElement.clientWidth;
    return [...document.querySelectorAll("body *")]
      .filter((node) => {
        const box = node.getBoundingClientRect();
        const style = getComputedStyle(node);
        return (
          box.width > 0 &&
          style.display !== "none" &&
          style.position !== "fixed" &&
          !node.closest(".sr-only") &&
          box.right > limit + 1
        );
      })
      .map(
        (node) =>
          node.tagName.toLowerCase() + "." + (node.getAttribute("class") ?? "").slice(0, 40),
      );
  });

/**
 * Buttons whose words do not fit inside them, or that stick out of the screen. A button without words (an (i), a radio) has
 * nothing to cut: the larger target it draws around itself to be easy to touch is not a word that overflows.
 */
const cutButtons = (page: Page) =>
  page.evaluate(() =>
    [...document.querySelectorAll<HTMLElement>("main button, main a")]
      .filter((node) => node.offsetWidth > 0 && !node.closest(".sr-only"))
      .filter(
        (node) =>
          (node.textContent.trim() !== "" &&
            node.scrollWidth > node.clientWidth + 1 &&
            getComputedStyle(node).display.includes("flex") &&
            getComputedStyle(node).overflowX === "visible") ||
          (node.tagName === "BUTTON" &&
            node.getBoundingClientRect().right > document.documentElement.clientWidth + 1),
      )
      .map((node) => node.textContent),
  );

for (const locale of LANGUAGES)
  test(`no button is cut on a phone (${locale})`, async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await signIn(page, USERS.owner);
    await speak(page, locale);
    for (const path of [
      "/org/settings",
      "/org/invitations",
      "/billing",
      "/billing/plans",
      "/account",
    ]) {
      await open(page, path);
      expect([path, await cutButtons(page)]).toEqual([path, []]);
      expect([path, await pageOverflow(page)]).toEqual([path, 0]);
    }
  });

for (const width of WIDTHS) {
  test.describe(`${width} px`, () => {
    test.use({ viewport: { width, height: width < 768 ? 800 : 900 } });

    test("sign-in has no page-level horizontal scroll and nothing cut", async ({ page }) => {
      await page.goto("/sign-in");
      await expect(page.getByRole("heading", { name: "Welcome back" })).toBeVisible();
      expect(await pageOverflow(page)).toBeLessThanOrEqual(0);
      expect(await cutOff(page)).toEqual([]);
    });

    test("the shell uses the structure of its width and does not scroll sideways", async ({
      page,
    }) => {
      await signIn(page, USERS.owner);
      await expect(page.getByRole("heading", { name: /^Hello, /, level: 1 })).toBeVisible();
      expect(await pageOverflow(page)).toBeLessThanOrEqual(0);
      expect(await cutOff(page)).toEqual([]);

      const tabBar = page
        .getByRole("navigation", { name: "Main menu" })
        .and(page.locator(":visible"));
      const sidebar = page.getByRole("complementary");
      const menuButton = page.getByRole("button", { name: "Open the menu" });
      if (width < 768) {
        // Phone: header block, tab bar with "More", no sidebar, no top bar
        // Home, Company (its tabs live inside the page) and Account
        await expect(tabBar.getByRole("link")).toHaveCount(3);
        await expect(tabBar.getByRole("button", { name: "More" })).toBeVisible();
        await expect(sidebar).toBeHidden();
        await expect(menuButton).toBeHidden();
        const box = await tabBar.boundingBox();
        expect(box?.y ?? 0).toBeGreaterThan(400);
        // Touch targets of 44 px
        for (const target of await tabBar.getByRole("link").all()) {
          expect((await target.boundingBox())?.height ?? 0).toBeGreaterThanOrEqual(44);
        }
        await tabBar.getByRole("button", { name: "More" }).click();
        await expect(page.getByRole("dialog", { name: "More" })).toBeVisible();
      } else if (width < 1024) {
        // Tablet: the sidebar is a drawer opened from the top bar
        await expect(sidebar).toBeHidden();
        await expect(menuButton).toBeVisible();
        await menuButton.click();
        const drawer = page.getByRole("dialog", { name: "Main menu" });
        await expect(drawer).toBeVisible();
        await expect(drawer.getByRole("link", { name: "Company" })).toBeVisible();
      } else {
        await expect(sidebar).toBeVisible();
        await expect(menuButton).toBeHidden();
        await expect(page.getByRole("link", { name: "Company" }).first()).toBeVisible();
      }
    });
  });
}

test.describe("horizontal scrollers", () => {
  test("scroll but never show a scrollbar line", async ({ page }) => {
    await page.goto("/sign-in");
    const result = await page.evaluate(() => {
      const holder = document.createElement("div");
      holder.className = "hscroll";
      holder.style.width = "200px";
      holder.innerHTML = `<div style="width:1000px;height:20px"></div>`;
      document.body.append(holder);
      const style = getComputedStyle(holder);
      const scrolls = holder.scrollWidth > holder.clientWidth;
      return {
        overflowX: style.overflowX,
        scrollbarWidth: style.scrollbarWidth,
        // A visible scrollbar would add height to the box
        extraHeight: holder.offsetHeight - holder.clientHeight,
        scrolls,
      };
    });
    expect(result.overflowX).toBe("auto");
    expect(result.scrolls).toBe(true);
    expect(result.extraHeight).toBe(0);
    if (result.scrollbarWidth !== "") expect(result.scrollbarWidth).toBe("none");
  });

  test("nothing but HScroll sets overflow-x on a page", async ({ page }) => {
    await signIn(page, USERS.owner);
    const offenders = await page.evaluate(() =>
      [...document.querySelectorAll("body *")]
        .filter((node) => ["auto", "scroll"].includes(getComputedStyle(node).overflowX))
        .filter((node) => !node.classList.contains("hscroll"))
        // Scrolling lists of menus and the palette scroll vertically; their x axis is `auto` by the CSS spec
        .filter((node) => getComputedStyle(node).overflowY === "visible")
        .map((node) => node.tagName),
    );
    expect(offenders).toEqual([]);
  });
});
