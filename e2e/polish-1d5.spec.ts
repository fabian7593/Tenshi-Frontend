import { expect, test } from "@playwright/test";
import { USERS, open, resetMock, signIn, useTheme } from "./helpers";

test.beforeEach(async ({ request }) => {
  await resetMock(request);
});

test.describe("polish 1d.5 on the components page", () => {
  test.beforeEach(async ({ page }) => {
    await useTheme(page, "dark");
    await page.setViewportSize({ width: 1366, height: 800 });
    await page.goto("/dev/components");
    await expect(page.getByRole("heading", { name: "Components", level: 1 })).toBeVisible();
  });

  test("the info-tip lives in a portal and stays inside the screen", async ({ page }) => {
    const tip = page.getByRole("button", { name: "More about With info-tip" });
    await tip.scrollIntoViewIfNeeded();
    await tip.focus();
    const note = page.getByRole("note");
    await expect(note).toBeVisible();
    expect(
      await note.evaluate(
        (node) =>
          node.closest("[data-radix-popper-content-wrapper]")?.parentElement === document.body,
      ),
    ).toBe(true);
    const box = await note.boundingBox();
    const view = page.viewportSize();
    expect(box).not.toBeNull();
    if (box === null || view === null) return;
    expect(box.x).toBeGreaterThanOrEqual(0);
    expect(box.x + box.width).toBeLessThanOrEqual(view.width);
    expect(box.y + box.height).toBeLessThanOrEqual(view.height);
    await page.keyboard.press("Escape");
    await expect(note).toHaveCount(0);
  });

  test("the horizontal scroller moves with the arrow buttons and with a mouse drag", async ({
    page,
  }) => {
    const scroller = page.getByRole("group", { name: "Wide content" });
    await scroller.scrollIntoViewIfNeeded();
    await page.setViewportSize({ width: 600, height: 800 });
    await scroller.scrollIntoViewIfNeeded();
    const left = () => scroller.evaluate((node) => node.scrollLeft);
    expect(await left()).toBe(0);
    await scroller.hover();
    // A click that came before the page was ready does nothing: it is clicked again until the list moves
    await expect(async () => {
      await page.getByRole("button", { name: "Scroll right" }).first().click();
      await expect.poll(left, { timeout: 1_500 }).toBeGreaterThan(50);
    }).toPass({ timeout: 10_000 });
    await page.waitForTimeout(700);
    const before = await left();
    const box = await scroller.boundingBox();
    if (box === null) throw new Error("no box");
    await page.mouse.move(box.x + 100, box.y + 8);
    await page.mouse.down();
    await page.mouse.move(box.x + 200, box.y + 8, { steps: 6 });
    await page.mouse.up();
    expect(await left()).toBeLessThan(before - 40);
    // The plain vertical wheel is the page's: it does not move the list sideways. A sideways wheel (trackpad) does
    const wheelBefore = await left();
    await page.mouse.move(box.x + 200, box.y + 8);
    await page.mouse.wheel(0, 60);
    await page.waitForTimeout(300);
    expect(await left()).toBe(wheelBefore);
    // the page moved under the pointer (in Firefox it glides for a while): point at the list again once it stands still
    await scroller.hover({ position: { x: 200, y: 8 } });
    // For a moment Firefox keeps sending the wheel to what the last wheel moved (the page): it turns until the list takes it
    await expect(async () => {
      await page.mouse.wheel(60, 0);
      expect(await left()).not.toBe(wheelBefore);
    }).toPass({ timeout: 5000 });
  });

  test("the phone field gives E.164, searches countries and shows SVG flags", async ({ page }) => {
    const input = page.getByRole("textbox", { name: "Phone", exact: true }).first();
    await input.scrollIntoViewIfNeeded();
    await input.fill("8888 7777");
    await expect(page.getByTestId("phone-e164")).toHaveText("+50688887777");
    await page.locator("button[role=combobox]:has([data-testid=phone-dial])").first().click();
    await page.getByPlaceholder("Search country or code").fill("+34");
    await expect(page.getByRole("option").first()).toContainText("+34");
    await expect(page.getByRole("option").first().locator("svg")).toHaveCount(1);
    await page.getByRole("option").first().click();
    await expect(page.getByTestId("phone-dial").first()).toHaveText("+34");
  });
});

test.describe("scroll with touch", () => {
  test.use({ viewport: { width: 390, height: 800 }, hasTouch: true, isMobile: true });
  test("the horizontal scroller is not blocked on a phone", async ({ page }) => {
    await page.goto("/dev/components");
    const scroller = page.getByRole("group", { name: "Wide content" });
    await scroller.scrollIntoViewIfNeeded();
    const style = await scroller.evaluate((node) => {
      const css = getComputedStyle(node);
      return { overflowX: css.overflowX, touchAction: css.touchAction };
    });
    expect(style.overflowX).toBe("auto");
    expect(["auto", "pan-x", "manipulation"]).toContain(style.touchAction);
    await scroller.evaluate((node) => {
      node.scrollLeft = 120;
    });
    expect(await scroller.evaluate((node) => node.scrollLeft)).toBeGreaterThan(50);
  });
});

test.describe("the table does not jump when paging", () => {
  test("scrollY and the height of the table stay the same", async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 600 });
    await signIn(page, USERS.superAdmin);
    await open(page, "/platform/users");
    const table = page.getByRole("table", { name: "Users" });
    await expect(table).toBeVisible();
    await page.mouse.wheel(0, 400);
    await page.waitForTimeout(300);
    const y = await page.evaluate(() => window.scrollY);
    const height = (await table.boundingBox())?.height ?? 0;
    const next = page.getByRole("button", { name: "Next page" });
    await next.scrollIntoViewIfNeeded();
    const y1 = await page.evaluate(() => window.scrollY);
    // The height is sampled inside the page on every frame: a handle held from the test side can be released while
    // React swaps the rows ("Object ... was not bound in the connection"), and a frame is what the person sees anyway
    await page.evaluate(() => {
      const sampler = window as unknown as { tableHeights: number[]; stopSampling: () => void };
      sampler.tableHeights = [];
      let running = true;
      const tick = () => {
        if (!running) return;
        const usersTable = Array.from(document.querySelectorAll("table")).find(
          (node) =>
            node.getAttribute("aria-label") === "Users" ||
            node.caption?.textContent.trim() === "Users",
        );
        if (usersTable !== undefined)
          sampler.tableHeights.push(usersTable.getBoundingClientRect().height);
        requestAnimationFrame(tick);
      };
      requestAnimationFrame(tick);
      sampler.stopSampling = () => {
        running = false;
      };
    });
    await next.click();
    await expect(page).toHaveURL(/page=2/);
    await expect(page.getByText("Showing 26 to 50 of 61")).toBeVisible();
    // A client-side page change keeps the window: a full reload would lose the sampler and fail here, as it should
    const sampled = await page.evaluate(() => {
      const sampler = window as unknown as { tableHeights: number[]; stopSampling: () => void };
      sampler.stopSampling();
      return sampler.tableHeights.filter((value) => value > 0);
    });
    expect(Math.abs((await page.evaluate(() => window.scrollY)) - y1)).toBeLessThan(2);
    expect(sampled.length).toBeGreaterThan(0);
    for (const value of sampled) expect(Math.abs(value - height)).toBeLessThan(2);
    expect(y).toBeGreaterThanOrEqual(0);
  });
});
